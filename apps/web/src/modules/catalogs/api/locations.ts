import { OpListCountries, OpListUbigeos } from '@open-reclamos/rpc-client'
import {
	listRecords,
	parsePage,
	type Request,
	record,
	text,
} from '@/shared/api/responses'
import { rpc } from '@/shared/api/rpc'
import type { AutocompleteOption } from '@/shared/components/forms/autocomplete-field'

export async function searchUbigeos(
	query: string,
	signal?: AbortSignal,
	request: Request = rpc,
): Promise<AutocompleteOption[]> {
	signal?.throwIfAborted()

	if (!query.trim()) {
		return []
	}

	return listRecords(
		OpListUbigeos,
		(value) => {
			const data = record(value)

			return {
				value: text(data.id),
				label: `${text(data.district)}, ${text(data.province)}, ${text(data.department)}`,
			}
		},
		signal,
		request,
		{ filters: { search: query.trim() } },
	)
}

let countriesPromise: Promise<CountryRow[]> | null = null

interface CountryRow {
	id: string
	name: string
	iso2: string
	phoneCode: string
}

export function getCountries(
	signal?: AbortSignal,
	request: Request = rpc,
): Promise<CountryRow[]> {
	signal?.throwIfAborted()

	countriesPromise ??= request<unknown>(OpListCountries, {
		filters: { all: true },
	})
		.then(
			(response) =>
				parsePage(response, (value) => {
					const data = record(value)

					return {
						id: text(data.id),
						name: text(data.name),
						iso2: text(data.iso2),
						phoneCode: text(data.phone_code),
					}
				}).rows,
		)
		.catch((error) => {
			countriesPromise = null
			throw error
		})

	return countriesPromise
}
