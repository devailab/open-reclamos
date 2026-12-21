package locations

import (
	"context"

	"openreclamos.com/api/internal/shared/auth"
	"openreclamos.com/api/internal/shared/operation"
	"openreclamos.com/api/internal/shared/utils"
)

// ListCountries devuelve los países sembrados; con el filtro "all" los devuelve
// todos en una sola respuesta, sin paginar.
func (f *Feature) ListCountries(ctx context.Context, _ auth.Principal, in operation.Input) (operation.Output, error) {
	countries, err := f.deps.Repo.ListCountries(ctx)
	if err != nil {
		return operation.Output{}, err
	}

	if utils.Bool(in.Filters, "all") {
		return operation.Record(map[string]any{"rows": countries, "total": len(countries)}), nil
	}

	return operation.Rows(countries, in), nil
}
