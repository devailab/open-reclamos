import { startOfDay } from 'date-fns'
import {
	type FC,
	type ReactNode,
	useId,
	useImperativeHandle,
	useState,
} from 'react'
import { IcCalendar } from '@/shared/components/icons/ic-calendar'

import { Button } from '@/shared/components/ui/button'
import { Calendar } from '@/shared/components/ui/calendar'
import { Label } from '@/shared/components/ui/label'
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from '@/shared/components/ui/popover'
import type { FormFieldProps } from '@/shared/hooks/use-form'
import { formatDateLong } from '@/shared/lib/formatters'
import { cn } from '@/shared/lib/utils'

export interface DateFieldProps extends FormFieldProps<Date | null> {
	label?: ReactNode
	placeholder?: string
	className?: string
	disabled?: boolean
	minDate?: Date
	maxDate?: Date
}

const DateField: FC<DateFieldProps> = ({
	label,
	value,
	ref,
	onValueChange,
	placeholder,
	className,
	disabled,
	minDate,
	maxDate,
	validate,
}) => {
	const [error, setError] = useState<string | null>(null)
	const [open, setOpen] = useState(false)
	const inputId = useId()

	useImperativeHandle(ref, () => ({
		focus: () => {
			// El popover no tiene método focus directo
		},
		validate: () => {
			if (!validate) {
				return null
			}

			const validationError = validate(value ?? null)

			setError(validationError)

			return validationError
		},
		clearError: () => setError(null),
	}))

	const handleSelect = (date: Date | undefined) => {
		onValueChange?.(date || null)
		setOpen(false)

		// Validar en tiempo real si hay error
		if (error && validate) {
			const validationError = validate(date || null)

			setError(validationError)
		}
	}

	const formatDate = (date: Date | null) => {
		if (!date) {
			return null
		}
		return formatDateLong(date)
	}

	const hasError = Boolean(error)

	return (
		<div className={cn('w-full space-y-1', className)}>
			{label && (
				<Label
					htmlFor={inputId}
					className={cn(hasError && 'text-destructive')}
				>
					{label}
				</Label>
			)}

			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					render={
						<Button
							type='button'
							variant='outline'
							id={inputId}
							disabled={disabled}
							className={cn(
								'w-full justify-between font-normal',
								!value && 'text-muted-foreground',
								hasError &&
									'border-destructive ring-destructive/20',
							)}
							aria-invalid={hasError}
						>
							{value
								? formatDate(value)
								: placeholder || 'Selecciona una fecha'}
							<IcCalendar className='size-4' />
						</Button>
					}
				/>
				<PopoverContent className='w-auto p-0' align='start'>
					<Calendar
						mode='single'
						required
						selected={value || undefined}
						defaultMonth={value ?? undefined}
						onSelect={handleSelect}
						captionLayout='dropdown'
						startMonth={minDate}
						endMonth={maxDate}
						disabled={(date) => {
							if (minDate && date < startOfDay(minDate)) {
								return true
							}
							if (maxDate && date > startOfDay(maxDate)) {
								return true
							}
							return false
						}}
					/>
				</PopoverContent>
			</Popover>

			{error && <p className='text-sm text-destructive mt-1'>{error}</p>}
		</div>
	)
}

DateField.displayName = 'DateField'

export default DateField
