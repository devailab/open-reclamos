import { mkdir } from 'node:fs/promises'
import { exe, root, run } from './run'

const binary = `${root}/.cache/open-reclamos${exe}`

await mkdir(`${root}/.cache`, { recursive: true })

await run(
	[
		'go',
		'build',
		'-o',
		binary,
		'./cmd/open-reclamos',
	],
	`${root}/apps/api`,
)

const args = [binary]

if (await Bun.file(`${root}/.env`).exists()) {
	args.push('--env-file', `${root}/.env`)
}

args.push('serve')

await run(args, `${root}/apps/api`)
