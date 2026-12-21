import {
	OpGetPublicBook,
	OpListCountries,
	OpListUbigeos,
	OpSubmitComplaint,
	OpTrackComplaint,
} from '@open-reclamos/rpc-client'
import { publicRPC } from '@/shared/api/public-rpc'
import {
	presentation,
	submissionData,
	type WirePage,
	type WireRecord,
} from '../../adapters'
import type { PublicHistoryEntry } from '../../types'
import type { FlatReason } from './reason-tree-field'
import type { CountryOption } from './step-consumer'

async function action<T>(
	execute: () => Promise<T>,
): Promise<{ success: true; data: T } | { success: false; error: string }> {
	try {
		return { success: true, data: await execute() }
	} catch (error) {
		return {
			success: false,
			error:
				error instanceof Error
					? error.message
					: 'No se pudo completar la operación. Intenta nuevamente.',
		}
	}
}

let countriesPromise: Promise<CountryOption[]> | null = null

function getCountries(signal?: AbortSignal): Promise<CountryOption[]> {
	signal?.throwIfAborted()

	countriesPromise ??= publicRPC<WirePage>(OpListCountries, {
		filters: { all: true },
	})
		.then((page) =>
			(page.rows ?? []).map((row) => presentation<CountryOption>(row)),
		)
		.catch((error) => {
			countriesPromise = null
			throw error
		})

	return countriesPromise
}

export interface PublicStore {
	id: string
	name: string
	slug: string
	type: string
	address: string | null
	addressType: string | null
	url: string | null
	formEnabled: boolean
}

export interface PublicOrganization {
	id: string
	slug: string
	name: string
	legalName: string
	taxId: string
	address: string
	addressType: string
	website: string | null
	logoKey: string | null
	formEnabled: boolean
	responseDeadlineDays: number
}

export async function getPublicBook(
	slug: string,
	kind: 'store' | 'organization',
	signal?: AbortSignal,
) {
	const [book, countries] = await Promise.all([
		publicRPC<{
			organization: WireRecord
			stores: WireRecord[] | null
			reasons: WireRecord[] | null
			turnstile_enabled: boolean
			turnstile_site_key: string
		}>(OpGetPublicBook, { id: slug, data: { kind } }, signal),
		getCountries(signal),
	])

	return {
		organization: presentation<PublicOrganization>({
			address_type: '',
			website: null,
			...book.organization,
		}),
		stores: (book.stores ?? []).map((row) =>
			presentation<PublicStore>({ address_type: null, ...row }),
		),
		reasons: (book.reasons ?? []).map((row) =>
			presentation<FlatReason>(row),
		),
		countries,
		turnstileEnabled: book.turnstile_enabled,
		turnstileSiteKey: book.turnstile_site_key,
	}
}

export function submitComplaint(input: Record<string, unknown>) {
	return action(async () => {
		const data = submissionData(input)

		const result = await publicRPC<{
			tracking_code: string
			correlative: string
			response_deadline: string
		}>(OpSubmitComplaint, { data })

		return {
			trackingCode: result.tracking_code,
			correlative: result.correlative,
			responseDeadline: new Date(result.response_deadline),
		}
	})
}

export interface TrackingResult {
	id: string
	trackingCode: string
	correlative: string
	status: string
	type: string
	createdAt: Date
	responseDeadline: Date | null
	history: PublicHistoryEntry[]
}

export function trackComplaint(code: string, organizationSlug: string) {
	return action(async () => {
		const result = await publicRPC<{
			complaint: WireRecord
			history: WireRecord[] | null
		}>(OpTrackComplaint, {
			data: {
				organization_slug: organizationSlug,
				tracking_code: code.trim().toUpperCase(),
			},
		})

		return {
			...presentation<Omit<TrackingResult, 'history'>>(result.complaint),
			history: (result.history ?? []).map((row) =>
				presentation<PublicHistoryEntry>(row),
			),
		}
	})
}

interface UbigeoOption {
	value: string
	label: string
	district: string
	haystack: string
}

const UBIGEO_EMPTY_QUERY_LIMIT = 100
const UBIGEO_RESULT_LIMIT = 200

let ubigeosPromise: Promise<UbigeoOption[]> | null = null

const normalize = (value: string) =>
	value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()

async function fetchAllUbigeos(): Promise<UbigeoOption[]> {
	const result = await publicRPC<WirePage>(OpListUbigeos, {
		filters: { all: true },
	})

	return (result.rows ?? []).map((row) => {
		const label = [row.district, row.province, row.department].join(', ')

		return {
			value: String(row.id),
			label,
			district: normalize(String(row.district ?? '')),
			haystack: normalize(label),
		}
	})
}

/** Descarga todos los distritos una sola vez y los guarda en caché. */
export function loadUbigeos() {
	ubigeosPromise ??= fetchAllUbigeos().catch((error) => {
		ubigeosPromise = null
		throw error
	})

	return ubigeosPromise
}

/** Menor es mejor: prioriza coincidencias en el nombre del distrito. */
function rank(option: UbigeoOption, term: string) {
	if (option.district === term) {
		return 0
	}

	if (option.district.startsWith(term)) {
		return 1
	}

	if (option.district.includes(` ${term}`)) {
		return 2
	}

	if (option.district.includes(term)) {
		return 3
	}

	return option.haystack.includes(term) ? 4 : -1
}

export async function searchUbigeos(search: string) {
	const all = await loadUbigeos()
	const term = normalize(search.trim())

	if (!term) {
		return all
			.slice(0, UBIGEO_EMPTY_QUERY_LIMIT)
			.map(({ value, label }) => ({ value, label }))
	}

	return all
		.map((option, index) => ({ option, index, rank: rank(option, term) }))
		.filter((entry) => entry.rank >= 0)
		.sort(
			(a, b) =>
				a.rank - b.rank ||
				a.option.district.length - b.option.district.length ||
				a.index - b.index,
		)
		.slice(0, UBIGEO_RESULT_LIMIT)
		.map(({ option }) => ({ value: option.value, label: option.label }))
}
