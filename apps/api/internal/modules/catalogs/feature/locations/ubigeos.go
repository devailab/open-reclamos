package locations

import (
	"context"

	"openreclamos.com/api/internal/shared/auth"
	"openreclamos.com/api/internal/shared/operation"
	"openreclamos.com/api/internal/shared/utils"
)

// ListUbigeos busca distritos por código exacto o por texto; con el filtro
// "all" devuelve todos, sin paginar, para que el cliente los filtre localmente.
func (f *Feature) ListUbigeos(ctx context.Context, _ auth.Principal, in operation.Input) (operation.Output, error) {
	if utils.Bool(in.Filters, "all") {
		ubigeos, err := f.deps.Repo.ListAllUbigeos(ctx)
		if err != nil {
			return operation.Output{}, err
		}

		rows := make([]map[string]any, len(ubigeos))

		for i, u := range ubigeos {
			rows[i] = map[string]any{
				"id":         u.ID,
				"department": u.Department,
				"province":   u.Province,
				"district":   u.District,
			}
		}

		return operation.Record(map[string]any{"rows": rows, "total": len(rows)}), nil
	}

	if code := utils.Text(in.Filters, "ubigeo_code"); code != "" {
		ubigeos, err := f.deps.Repo.FindUbigeosByCode(ctx, code)

		return operation.Rows(ubigeos, in), err
	}

	ubigeos, err := f.deps.Repo.SearchUbigeos(ctx, utils.Text(in.Filters, "search"))

	return operation.Rows(ubigeos, in), err
}
