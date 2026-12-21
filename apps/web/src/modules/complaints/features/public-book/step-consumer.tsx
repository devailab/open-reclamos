import { type FC, useEffect } from 'react'
import AutocompleteField, {
	type AutocompleteOption,
} from '@/shared/components/forms/autocomplete-field'
import BooleanField from '@/shared/components/forms/boolean-field'
import ChoiceCardField from '@/shared/components/forms/choice-card-field'
import type { ComboboxOption } from '@/shared/components/forms/combobox-field'
import ComboboxField from '@/shared/components/forms/combobox-field'
import SelectField, {
	type SelectOption,
} from '@/shared/components/forms/select-field'
import TextField from '@/shared/components/forms/text-field'
import { IcCall } from '@/shared/components/icons/ic-call'
import { Separator } from '@/shared/components/ui/separator'
import { DOCUMENT_TYPE_OPTIONS } from '@/shared/constants/options'
import type { useForm } from '@/shared/hooks/use-form'
import { required } from '@/shared/lib/validators'
import {
	maxText,
	validateConsumerName,
	validateDocumentNumber,
	validateEmail,
	validateLegalName,
	validateRuc,
} from '../../validation'
import { loadUbigeos, searchUbigeos } from './api'

export interface CountryOption {
	id: string
	name: string
	iso2: string
	phoneCode: string
}

export interface Step1Values {
	personType: 'natural' | 'juridical'
	// Natural only: documento de la persona. Para jurídica, el documento persistido es el del contacto.
	documentType: SelectOption | null
	documentNumber: string | null
	// Natural person
	firstName: string | null
	lastName: string | null
	isMinor: boolean
	guardianDocumentType: SelectOption | null
	guardianDocumentNumber: string | null
	guardianFirstName: string | null
	guardianLastName: string | null
	// Juridical person
	legalName: string | null
	// Juridical contact person
	contactDocumentType: SelectOption | null
	contactDocumentNumber: string | null
	contactFirstName: string | null
	contactLastName: string | null
	// Contact info (shared)
	email: string | null
	dialCodeOption: ComboboxOption | null
	phone: string | null
	ubigeoOption: AutocompleteOption | null
	address: string | null
}

export function getPhoneCodeOptions(
	countries: CountryOption[],
): ComboboxOption[] {
	return countries.map(mapCountryToDialCodeOption)
}

const RUC_OPTION: SelectOption = { value: 'RUC', label: 'RUC' }

function mapCountryToDialCodeOption(country: CountryOption): ComboboxOption {
	return {
		value: country.iso2,
		label: `+${country.phoneCode} — ${country.name}`,
	}
}

export function getDefaultDialCodeOption(
	countries: CountryOption[],
): ComboboxOption | null {
	const peruCountry =
		countries.find((country) => country.iso2.toUpperCase() === 'PE') ??
		countries.find((country) => country.phoneCode === '51')

	return peruCountry ? mapCountryToDialCodeOption(peruCountry) : null
}

export function createStep1Initial(
	defaultDialCodeOption: ComboboxOption | null = null,
): Step1Values {
	return {
		personType: 'natural',
		documentType: null,
		documentNumber: null,
		firstName: null,
		lastName: null,
		isMinor: false,
		guardianDocumentType: null,
		guardianDocumentNumber: null,
		guardianFirstName: null,
		guardianLastName: null,
		legalName: null,
		contactDocumentType: null,
		contactDocumentNumber: null,
		contactFirstName: null,
		contactLastName: null,
		email: null,
		dialCodeOption: defaultDialCodeOption,
		phone: null,
		ubigeoOption: null,
		address: null,
	}
}

export const STEP1_INITIAL: Step1Values = createStep1Initial()

interface StepConsumerProps {
	register: ReturnType<typeof useForm<Step1Values>>['register']
	values: Step1Values

	countries: CountryOption[]
	disabled?: boolean
}

export const StepConsumer: FC<StepConsumerProps> = ({
	register,
	values,
	countries,
	disabled,
}) => {
	const phoneCodeOptions = getPhoneCodeOptions(countries)

	// Precarga todos los distritos para que la búsqueda sea local e instantánea
	useEffect(() => {
		loadUbigeos().catch(() => {})
	}, [])

	const isNatural = values.personType === 'natural'
	const isJuridical = values.personType === 'juridical'

	return (
		<div className='space-y-6'>
			{/* Tipo de persona */}
			<div>
				<ChoiceCardField
					{...register('personType')}
					label='Tipo de persona'
					value={values.personType}
					options={[
						{
							value: 'natural',
							label: 'Persona natural',
							description: 'Para reclamos a título personal.',
						},
						{
							value: 'juridical',
							label: 'Persona jurídica',
							description: 'Para empresas o instituciones.',
						},
					]}
					disabled={disabled}
					columns={2}
				/>
			</div>

			{/* Datos de persona natural */}
			{isNatural && (
				<div className='space-y-4'>
					<p className='text-sm font-medium text-muted-foreground'>
						Datos personales
					</p>
					<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
						<SelectField
							{...register('documentType')}
							label='Tipo de documento *'
							placeholder='Selecciona...'
							options={DOCUMENT_TYPE_OPTIONS}
							validate={required}
							disabled={disabled}
						/>
						<TextField
							{...register('documentNumber')}
							label='Número de documento *'
							placeholder='12345678'
							validate={validateDocumentNumber(
								values.documentType?.value,
							)}
							disabled={disabled}
						/>
					</div>

					<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
						<TextField
							{...register('firstName')}
							label='Nombres *'
							placeholder='Juan'
							validate={validateConsumerName}
							disabled={disabled}
						/>
						<TextField
							{...register('lastName')}
							label='Apellidos *'
							placeholder='Pérez García'
							validate={validateConsumerName}
							disabled={disabled}
						/>
					</div>

					<BooleanField
						{...register('isMinor')}
						label='Es menor de edad'
						description='El reclamante es menor de 18 años'
						variant='normal'
						disabled={disabled}
					/>

					{values.isMinor && (
						<div className='space-y-4 rounded-lg border bg-muted/30 p-4'>
							<p className='text-sm font-medium'>
								Datos del padre o tutor legal
							</p>
							<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
								<SelectField
									{...register('guardianDocumentType')}
									label='Tipo de documento *'
									placeholder='Selecciona...'
									options={DOCUMENT_TYPE_OPTIONS}
									validate={required}
									disabled={disabled}
								/>
								<TextField
									{...register('guardianDocumentNumber')}
									label='Número de documento *'
									placeholder='12345678'
									validate={validateDocumentNumber(
										values.guardianDocumentType?.value,
									)}
									disabled={disabled}
								/>
							</div>
							<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
								<TextField
									{...register('guardianFirstName')}
									label='Nombres *'
									placeholder='María'
									validate={validateConsumerName}
									disabled={disabled}
								/>
								<TextField
									{...register('guardianLastName')}
									label='Apellidos *'
									placeholder='López Torres'
									validate={validateConsumerName}
									disabled={disabled}
								/>
							</div>
						</div>
					)}
				</div>
			)}

			{/* Datos de persona jurídica */}
			{isJuridical && (
				<div className='space-y-4'>
					<div className='space-y-4'>
						<p className='text-sm font-medium text-muted-foreground'>
							Datos de la empresa
						</p>
						<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
							<SelectField
								value={RUC_OPTION}
								onValueChange={() => {}}
								label='Tipo de documento'
								options={[RUC_OPTION]}
								disabled
							/>
							<TextField
								{...register('documentNumber')}
								label='RUC de la empresa *'
								placeholder='20552103816'
								validate={validateRuc}
								disabled={disabled}
							/>
						</div>

						<TextField
							{...register('legalName')}
							label='Razón social *'
							placeholder='Mi Empresa S.A.C.'
							validate={validateLegalName}
							disabled={disabled}
						/>
					</div>

					<Separator />

					<div className='space-y-4'>
						<p className='text-sm font-medium text-muted-foreground'>
							Datos del representante o contacto
						</p>
						<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
							<SelectField
								{...register('contactDocumentType')}
								label='Tipo de documento *'
								placeholder='Selecciona...'
								options={DOCUMENT_TYPE_OPTIONS}
								validate={required}
								disabled={disabled}
							/>
							<TextField
								{...register('contactDocumentNumber')}
								label='Número de documento *'
								placeholder='12345678'
								validate={validateDocumentNumber(
									values.contactDocumentType?.value,
								)}
								disabled={disabled}
							/>
						</div>
						<div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
							<TextField
								{...register('contactFirstName')}
								label='Nombres *'
								placeholder='Juan'
								validate={validateConsumerName}
								disabled={disabled}
							/>
							<TextField
								{...register('contactLastName')}
								label='Apellidos *'
								placeholder='Pérez García'
								validate={validateConsumerName}
								disabled={disabled}
							/>
						</div>
					</div>
				</div>
			)}

			<Separator />

			{/* Datos de contacto */}
			<div className='space-y-4'>
				<p className='text-sm font-medium'>Datos de contacto</p>

				<TextField
					{...register('email')}
					label='Correo electrónico *'
					placeholder='correo@ejemplo.com'
					type='email'
					validate={validateEmail}
					disabled={disabled}
				/>

				<div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
					<ComboboxField
						{...register('dialCodeOption')}
						label='Código de país'
						placeholder='Selecciona...'
						searchPlaceholder='Buscar país...'
						options={phoneCodeOptions}
						disabled={disabled}
					/>
					<div className='sm:col-span-2'>
						<TextField
							{...register('phone')}
							validate={maxText(20)}
							label='Teléfono'
							placeholder='987 654 321'
							type='tel'
							disabled={disabled}
							prepend={
								values.dialCodeOption && (
									<IcCall className='h-4 w-4 text-muted-foreground' />
								)
							}
						/>
					</div>
				</div>

				<AutocompleteField
					{...register('ubigeoOption')}
					label='Distrito'
					placeholder='Busca tu distrito...'
					searchPlaceholder='Escribe el nombre del distrito...'
					emptyMessage='No se encontraron distritos con ese nombre.'
					onSearch={searchUbigeos}
					disabled={disabled}
				/>

				<TextField
					{...register('address')}
					validate={maxText(300)}
					label='Dirección'
					placeholder='Av. Principal 123'
					disabled={disabled}
				/>
			</div>
		</div>
	)
}
