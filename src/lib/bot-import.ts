import type { BotDefinition } from '@/stores/trading-store'

const SUPPORTED_CONTRACTS = new Set([
  'CALL',
  'PUT',
  'DIGITDIFF',
  'DIGITMATCH',
  'DIGITOVER',
  'DIGITUNDER',
  'DIGITEVEN',
  'DIGITODD',
])

function parsePositiveNumber(value: unknown, fallback: number, label: string, maximum: number): number {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > maximum) {
    throw new Error(`Uploaded bot ${label} must be greater than zero and no more than ${maximum}.`)
  }
  return parsed
}

function normalizeContract(value: unknown): string {
  const contract = String(value ?? '').trim().toUpperCase()
  const normalized = contract === 'OVER' ? 'DIGITOVER'
    : contract === 'UNDER' ? 'DIGITUNDER'
      : contract === 'EVEN' ? 'DIGITEVEN'
        : contract === 'ODD' ? 'DIGITODD'
          : contract
  if (!SUPPORTED_CONTRACTS.has(normalized)) {
    throw new Error('Uploaded bot uses an unsupported contract type.')
  }
  return normalized
}

function tradeTypeForContract(contract: string): string {
  if (contract.startsWith('DIGIT')) return 'Digits'
  return 'Rise/Fall'
}

function normalizeSymbol(value: unknown, fallback = '1HZ10V'): string {
  const symbol = String(value ?? fallback).trim().toUpperCase()
  if (!/^[A-Z0-9_]{2,20}$/.test(symbol)) throw new Error('Uploaded bot has an invalid market symbol.')
  return symbol
}

function normalizeDuration(value: unknown): number {
  const durationText = String(value ?? 1).trim()
  const duration = Number(durationText.match(/^\d+/)?.[0] ?? durationText)
  if (!Number.isInteger(duration) || duration < 1 || duration > 1000) {
    throw new Error('Uploaded bot duration must be between 1 and 1000 ticks.')
  }
  return duration
}

function createDefinition(
  name: string,
  values: { market?: unknown; symbol?: unknown; contractType?: unknown; contract?: unknown; stake?: unknown; duration?: unknown; durationTicks?: unknown; barrier?: unknown },
): BotDefinition {
  const contractType = normalizeContract(values.contractType ?? values.contract ?? 'CALL')
  const stake = parsePositiveNumber(values.stake, 0.5, 'stake', 100)
  const duration = normalizeDuration(values.durationTicks ?? values.duration)
  const needsBarrier = ['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH'].includes(contractType)
  const barrier = !needsBarrier || values.barrier === undefined ? undefined : Number(values.barrier)
  if (needsBarrier && barrier === undefined) {
    throw new Error(`${contractType} requires a numeric barrier in the uploaded bot configuration.`)
  }
  if (barrier !== undefined && (!Number.isInteger(barrier) || barrier < 0 || barrier > 9)) {
    throw new Error('Uploaded bot barrier must be a digit from 0 to 9.')
  }

  return {
    id: `upload-${Date.now()}`,
    name,
    market: normalizeSymbol(values.market ?? values.symbol),
    strategy: 'Imported template',
    contractType,
    tradeType: tradeTypeForContract(contractType),
    stake,
    duration: `${duration} tick${duration === 1 ? '' : 's'}`,
    barrier,
    description: 'Imported settings template. Custom Blockly entry logic is not executed.',
  }
}

function readXmlField(xml: string, name: string): string | undefined {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = xml.match(new RegExp(`<field\\b[^>]*\\bname=["']${escapedName}["'][^>]*>([\\s\\S]*?)<\\/field>`, 'i'))
  return match?.[1]?.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
}

function readXmlNumber(xml: string, valueName: string): number | undefined {
  const escapedName = valueName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const value = xml.match(new RegExp(`<value\\b[^>]*\\bname=["']${escapedName}["'][^>]*>([\\s\\S]*?)<\\/value>`, 'i'))?.[1]
  const number = value?.match(/<field\b[^>]*\bname=["']NUM["'][^>]*>([\d.]+)<\/field>/i)?.[1]
  return number === undefined ? undefined : Number(number)
}

function parseXmlTemplate(contents: string, fileName: string): BotDefinition {
  if (!/<xml\b/i.test(contents) || !/<\/xml>/i.test(contents)) {
    throw new Error('The uploaded XML file is not a valid Deriv bot template.')
  }

  const initialization = contents.match(/<statement\b[^>]*\bname=["']INITIALIZATION["'][^>]*>([\s\S]*?)<\/statement>/i)?.[1]
  const stake = initialization?.match(/<field\b[^>]*\bname=["']NUM["'][^>]*>([\d.]+)<\/field>/i)?.[1]
  const symbol = readXmlField(contents, 'SYMBOL_LIST')
  const contract = readXmlField(contents, 'TYPE_LIST') ?? readXmlField(contents, 'PURCHASE_LIST')
  const duration = readXmlNumber(contents, 'DURATION')
  const barrier = readXmlNumber(contents, 'PREDICTION')
  const name = fileName.replace(/\.[^/.]+$/, '') || 'Uploaded Bot'
  if (!symbol || !contract || stake === undefined || duration === undefined) {
    throw new Error('The XML bot must include a market, contract, numeric stake, and tick duration.')
  }

  return createDefinition(name, {
    symbol,
    contractType: contract,
    stake,
    duration,
    barrier,
  })
}

export function parseBotFile(contents: string, fileName: string): BotDefinition {
  const trimmed = contents.trim()
  if (!trimmed) throw new Error('The uploaded bot file is empty.')

  if (trimmed.startsWith('<')) return parseXmlTemplate(trimmed, fileName)

  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    throw new Error('Upload a valid Deriv XML template or JSON bot configuration.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The uploaded JSON bot configuration must be an object.')
  }

  const root = parsed as Record<string, unknown>
  const nested = root.config ?? root.bot
  const config = nested && typeof nested === 'object' && !Array.isArray(nested)
    ? nested as Record<string, unknown>
    : root
  const fileBaseName = fileName.replace(/\.[^/.]+$/, '') || 'Uploaded Bot'
  const name = typeof root.name === 'string' && root.name.trim() ? root.name.trim() : fileBaseName
  if ((config.market === undefined && config.symbol === undefined)
    || (config.contractType === undefined && config.contract === undefined)
    || (config.stake === undefined && config.amount === undefined)
    || (config.duration === undefined && config.durationTicks === undefined)) {
    throw new Error('JSON bot configuration must include market, contract, stake, and duration.')
  }

  return createDefinition(name, {
    ...config,
    stake: config.stake ?? config.amount,
    duration: config.duration,
    durationTicks: config.durationTicks,
  })
}
