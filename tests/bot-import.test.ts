import { describe, expect, it, vi } from 'vitest'
import { parseBotFile } from '@/lib/bot-import'
import { ImportedBotStrategy } from '@/lib/bots/imported-bot'
import { getImportedBotRunner, GoldmineDerivConnection } from '@/lib/bots/goldmine-m1-runner'
import { DerivTick } from '@/lib/deriv-websocket'

describe('bot file imports', () => {
  it('imports market, contract, stake, duration, and prediction from Deriv XML', () => {
    const xml = `<xml><block type="trade"><field name="SYMBOL_LIST">R_50</field><field name="TYPE_LIST">DIGITDIFF</field><statement name="INITIALIZATION"><block><field name="NUM">0.35</field></block></statement><block type="tradeOptions"><value name="DURATION"><block><field name="NUM">2</field></block></value><value name="PREDICTION"><block><field name="NUM">4</field></block></value></block></block></xml>`

    expect(parseBotFile(xml, 'sample.xml')).toMatchObject({
      name: 'sample',
      market: 'R_50',
      contractType: 'DIGITDIFF',
      stake: 0.35,
      duration: '2 ticks',
      barrier: undefined,
    })
  })

  it('imports JSON config and rejects unsupported contracts and malformed files', () => {
    expect(parseBotFile(JSON.stringify({
      name: 'JSON bot',
      config: { symbol: '1HZ25V', contractType: 'DIGITOVER', barrier: 2, stake: 1, duration: '3 ticks' },
    }), 'ignored.json')).toMatchObject({
      name: 'JSON bot',
      market: '1HZ25V',
      contractType: 'DIGITOVER',
      barrier: 2,
      stake: 1,
      duration: '3 ticks',
    })

    expect(() => parseBotFile('{"market":"R_50","contractType":"UNKNOWN","stake":0.5,"duration":1}', 'bad.json')).toThrow(/unsupported contract/i)
    expect(() => parseBotFile('{broken', 'bad.json')).toThrow(/valid Deriv XML|JSON/i)
  })
})

describe('imported bot template execution', () => {
  it('places the imported contract on a paced tick schedule and applies configured session limits', () => {
    const strategy = new ImportedBotStrategy({
      id: 'upload-test',
      symbol: 'R_50',
      contractType: 'DIGITDIFF',
      initialStake: 0.35,
      durationTicks: 1,
      maxTrades: 1,
      stopLoss: 2,
      takeProfit: 2,
    })

    expect(strategy.onTick(3)).toBeNull()
    expect(strategy.onTick(3)).toBeNull()
    expect(strategy.onTick(3)).toMatchObject({
      contractType: 'DIGITDIFF',
      symbol: 'R_50',
      stake: 0.35,
      durationTicks: 1,
    })
    expect(strategy.onContractSettled({ won: false, profit: -0.35 }).stopped).toBe('MAX_TRADES')
    expect(strategy.onTick(3)).toBeNull()
  })

  it('uses the live Deriv runner for authorization, orders, and settlement tracking', async () => {
    let emitTick: ((tick: DerivTick) => void) | undefined
    let emitContract: ((contract: Record<string, any>) => void) | undefined
    const proposal = vi.fn(async () => ({ proposal: { id: 'imported-proposal', ask_price: 0.35 } }))
    const buy = vi.fn(async () => ({ buy: { contract_id: 803, balance_after: 99.65 } }))
    const connection: GoldmineDerivConnection = {
      isConnected: true,
      isAuthorized: true,
      connect: async () => undefined,
      authorize: async () => ({ authorize: { loginid: 'VRTC-IMPORTED', balance: 100 } }),
      proposal,
      buy,
      subscribeTicks: (_symbol, callback) => {
        emitTick = callback
        return () => undefined
      },
      subscribeContract: (_id, callback) => {
        emitContract = callback
        return () => undefined
      },
    }
    const onSettlement = vi.fn()
    const runner = getImportedBotRunner({
      token: 'demo-token',
      accountId: 'VRTC-IMPORTED',
      currency: 'USD',
      strategyName: 'Imported test',
      config: {
        id: 'upload-test',
        symbol: 'R_50',
        contractType: 'DIGITDIFF',
        initialStake: 0.35,
        durationTicks: 1,
        maxTrades: 1,
      },
      connection,
      onSettlement,
    })

    await runner.start()
    const makeTick = (quote: number): DerivTick => ({
      ask: quote,
      bid: quote,
      epoch: 1,
      id: String(quote),
      pip_size: 0,
      quote,
      symbol: 'R_50',
    })
    emitTick?.(makeTick(1))
    emitTick?.(makeTick(2))
    emitTick?.(makeTick(3))

    await vi.waitFor(() => expect(buy).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(emitContract).toBeDefined())
    expect(proposal).toHaveBeenCalledWith({
      amount: 0.35,
      basis: 'stake',
      contract_type: 'DIGITDIFF',
      currency: 'USD',
      duration: 1,
      duration_unit: 't',
      symbol: 'R_50',
    })
    emitContract?.({ is_sold: 1, status: 'lost', payout: 0, profit: -0.35, balance_after: 99.65 })

    expect(onSettlement).toHaveBeenCalledWith(expect.objectContaining({ stake: 0.35, profit: -0.35, won: false }))
    expect(runner.getState()).toMatchObject({ tradesPlaced: 1, losses: 1, stopped: 'MAX_TRADES' })
    runner.stop()
  })
})
