import type { BuyDecision } from '@/lib/bots/goldmine-m1'
import type { DerivTick } from '@/lib/deriv-websocket'

export interface ImportedBotConfig extends Record<string, unknown> {
  id: string
  symbol: string
  contractType: string
  initialStake: number
  durationTicks: number
  barrier?: number
  stopLoss?: number
  takeProfit?: number
  maxTrades?: number
}

export interface ImportedBotState {
  stake: number
  currentQuote: number | null
  totalProfit: number
  tradesPlaced: number
  wins: number
  losses: number
  stopped: null | 'TAKE_PROFIT' | 'STOP_LOSS' | 'MAX_TRADES'
}

interface NormalizedImportedBotConfig {
  id: string
  symbol: string
  contractType: string
  initialStake: number
  durationTicks: number
  barrier?: number
  stopLoss: number
  takeProfit: number
  maxTrades: number
}

export class ImportedBotStrategy {
  private readonly config: NormalizedImportedBotConfig
  private state: ImportedBotState
  private tickCount = 0

  constructor(config: ImportedBotConfig) {
    const stopLoss = config.stopLoss ?? 15
    const takeProfit = config.takeProfit ?? 30
    const maxTrades = config.maxTrades ?? 50
    if (!Number.isFinite(config.initialStake) || config.initialStake <= 0 || config.initialStake > 100) {
      throw new Error('Imported bot stake must be greater than zero and no more than 100.')
    }
    if (!Number.isInteger(config.durationTicks) || config.durationTicks < 1 || config.durationTicks > 1000) {
      throw new Error('Imported bot duration must be between 1 and 1000 ticks.')
    }
    if (![stopLoss, takeProfit].every((value) => Number.isFinite(value) && value > 0)) {
      throw new Error('Imported bot risk limits must be greater than zero.')
    }
    if (!Number.isInteger(maxTrades) || maxTrades < 1) {
      throw new Error('Imported bot trade limit must be at least one.')
    }
    if (['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH'].includes(config.contractType)
      && (config.barrier === undefined || !Number.isInteger(config.barrier) || config.barrier < 0 || config.barrier > 9)) {
      throw new Error(`${config.contractType} requires a barrier digit from 0 to 9.`)
    }

    this.config = { ...config, stopLoss, takeProfit, maxTrades }
    this.state = {
      stake: config.initialStake,
      currentQuote: null,
      totalProfit: 0,
      tradesPlaced: 0,
      wins: 0,
      losses: 0,
      stopped: null,
    }
  }

  onTick(_lastDigit: number, tick?: DerivTick): BuyDecision | null {
    if (tick && Number.isFinite(tick.quote)) this.state.currentQuote = tick.quote
    this.tickCount += 1
    if (this.state.stopped || this.state.tradesPlaced >= this.config.maxTrades || this.tickCount % 3 !== 0) return null

    return {
      contractType: this.config.contractType,
      symbol: this.config.symbol,
      stake: this.config.initialStake,
      durationTicks: this.config.durationTicks,
      ...(this.config.barrier === undefined ? {} : { barrier: this.config.barrier }),
    }
  }

  onContractSettled(result: { won: boolean; profit: number }): { stopped: ImportedBotState['stopped']; state: ImportedBotState } {
    this.state.tradesPlaced += 1
    this.state.wins += result.won ? 1 : 0
    this.state.losses += result.won ? 0 : 1
    this.state.totalProfit = Number((this.state.totalProfit + result.profit).toFixed(2))
    this.state.stopped = this.state.totalProfit >= this.config.takeProfit
      ? 'TAKE_PROFIT'
      : this.state.totalProfit <= -this.config.stopLoss
        ? 'STOP_LOSS'
        : this.state.tradesPlaced >= this.config.maxTrades
          ? 'MAX_TRADES'
          : null
    return { stopped: this.state.stopped, state: this.getState() }
  }

  onTradeRejected(): void {}

  getState(): ImportedBotState {
    return { ...this.state }
  }
}
