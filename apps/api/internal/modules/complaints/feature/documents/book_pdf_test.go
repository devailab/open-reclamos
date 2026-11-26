package documents

import (
	"context"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"openreclamos.com/api/internal/shared/database/models"
	"openreclamos.com/api/internal/shared/database/repository"
)

func TestLoadBookDocumentsPreservesOrderWithBoundedConcurrency(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows := make([]repository.ComplaintListItem, 60)
	releases := make(map[string]chan struct{}, len(rows))

	for index := range rows {
		id := fmt.Sprintf("%04d", index)
		rows[index].Complaint = models.Complaint{Correlative: id}
		releases[id] = make(chan struct{})
	}

	started := make(chan string, len(rows))
	finished := make(chan string, len(rows))
	var active atomic.Int32
	type result struct {
		documents []io.ReadSeeker
		err       error
	}
	done := make(chan result, 1)

	go func() {
		documents, err := loadBookDocuments(
			ctx,
			rows,
			func(ctx context.Context, complaint models.Complaint) ([]byte, error) {
				count := active.Add(1)
				defer active.Add(-1)

				if count > 5 {
					return nil, errors.New("más de cinco cargas a la vez")
				}

				started <- complaint.Correlative

				select {
				case <-releases[complaint.Correlative]:
					finished <- complaint.Correlative

					return []byte(complaint.Correlative), nil
				case <-ctx.Done():
					return nil, ctx.Err()
				}
			},
		)
		done <- result{documents, err}
	}()

	firstBatch := make([]string, 5)

	for index := range firstBatch {
		select {
		case firstBatch[index] = <-started:
		case <-ctx.Done():
			t.Fatal("las cinco cargas no empezaron en paralelo")
		}
	}

	slices.Sort(firstBatch)

	// termina las primeras cargas en otro orden para revisar el resultado final.
	for index := len(firstBatch) - 1; index >= 0; index-- {
		close(releases[firstBatch[index]])

		select {
		case <-finished:
		case <-ctx.Done():
			t.Fatal("una carga no terminó")
		}
	}

	for range len(rows) - len(firstBatch) {
		select {
		case id := <-started:
			close(releases[id])
		case <-ctx.Done():
			t.Fatal("no se cargaron los sesenta documentos")
		}
	}

	var output result

	select {
	case output = <-done:
	case <-ctx.Done():
		t.Fatal("la carga no terminó")
	}

	if output.err != nil {
		t.Fatal(output.err)
	}

	if len(output.documents) != len(rows) || active.Load() != 0 {
		t.Fatal("faltan documentos o quedaron cargas activas")
	}

	for index, document := range output.documents {
		data, err := io.ReadAll(document)

		if err != nil || string(data) != rows[index].Correlative {
			t.Fatalf("documento fuera de orden en %d: %q, %v", index, data, err)
		}
	}
}

func TestLoadBookDocumentsCancelsOtherLoadsOnFailure(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows := make([]repository.ComplaintListItem, 60)

	for index := range rows {
		rows[index].Complaint = models.Complaint{Correlative: fmt.Sprintf("%04d", index)}
	}

	expected := errors.New("falló el almacenamiento")
	started := make(chan struct{}, len(rows))
	fail := make(chan struct{})
	done := make(chan error, 1)
	var active atomic.Int32

	go func() {
		documents, err := loadBookDocuments(
			ctx,
			rows,
			func(ctx context.Context, complaint models.Complaint) ([]byte, error) {
				active.Add(1)
				defer active.Add(-1)
				started <- struct{}{}

				if complaint.Correlative == "0000" {
					select {
					case <-fail:
						return nil, expected
					case <-ctx.Done():
						return nil, ctx.Err()
					}
				}

				<-ctx.Done()

				return nil, ctx.Err()
			},
		)

		if documents != nil {
			done <- errors.New("se devolvió un libro incompleto")

			return
		}

		done <- err
	}()

	for range 5 {
		select {
		case <-started:
		case <-ctx.Done():
			t.Fatal("las cargas no empezaron")
		}
	}

	close(fail)

	select {
	case err := <-done:
		if !errors.Is(err, expected) || !strings.Contains(err.Error(), "constancia 0000") {
			t.Fatalf("no se conservó el error y su reclamo: %v", err)
		}
	case <-ctx.Done():
		t.Fatal("las demás cargas no se cancelaron")
	}

	if active.Load() != 0 {
		t.Fatal("quedaron cargas activas después del error")
	}
}

func TestLoadBookDocumentsDoesNotLoadAfterCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	documents, err := loadBookDocuments(
		ctx,
		make([]repository.ComplaintListItem, 60),
		func(context.Context, models.Complaint) ([]byte, error) {
			t.Error("no debe cargar documentos con el contexto cancelado")

			return nil, nil
		},
	)

	if !errors.Is(err, context.Canceled) || documents != nil {
		t.Fatalf("se esperaba cancelación sin documentos: %v", err)
	}
}
