'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import Link from 'next/link'
import { Play, ChevronLeft, AlertTriangle, X, Search } from 'lucide-react'
import DemoModeNotice from '@/components/shared/DemoModeNotice'
import { FREE_BOTS_COLLECTION, toBotDefinition } from '@/lib/free-bots'
import { useTradingStore } from '@/stores/trading-store'

export default function FreeBotsPage() {
  const router = useRouter()
  const setSelectedBot = useTradingStore((state) => state.setSelectedBot)
  const [rightPanelOpen, setRightPanelOpen] = useState(true)
  const [showDisclaimer, setShowDisclaimer] = useState(true)
  const [search, setSearch] = useState('')
  const [loadedBot, setLoadedBot] = useState<string | null>(null)

  const filtered = FREE_BOTS_COLLECTION.filter((bot) => bot.name.toLowerCase().includes(search.toLowerCase()))
  const selectedBot = FREE_BOTS_COLLECTION.find((bot) => bot.name === loadedBot)

  const openSelectedBot = () => {
    if (!selectedBot) return

    setSelectedBot(toBotDefinition(selectedBot))
    const botQuery = encodeURIComponent(selectedBot.name)
    if (selectedBot.name === 'Texas Even Bot') {
      router.push(`/dashboard/bot-builder?view=quick&bot=${botQuery}`)
    } else {
      router.push(`/dashboard/auto-trader?bot=${botQuery}`)
    }
  }

return (
    <div className="flex h-[calc(100vh-96px)] bg-[#0A0E1A] overflow-hidden relative">
      {/* Educational banner */}
      <div className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-r from-primary/10 via-transparent to-gold/10 border-b border-primary/20 px-4 py-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
        <span className="text-muted-foreground font-medium">New to Deriv bots?</span>
        <Link href="/learn" className="text-primary hover:underline font-semibold">Learn the basics</Link>
        <span className="text-[#8899AA] hidden sm:inline">·</span>
        <Link href="/bots/recommended" className="text-primary hover:underline font-semibold">View recommended bots</Link>
        <span className="text-[#8899AA] hidden sm:inline">·</span>
        <Link href="/strategies" className="text-primary hover:underline font-semibold">Browse strategies</Link>
      </div>

      {/* Main area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 pt-3"><DemoModeNotice /></div>
        {/* Search */}
        <div className="px-4 py-3 border-b border-[#1E2A40] bg-[#121829]">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8899AA]" />
            <input
              type="text"
              placeholder="Search bots..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#0A0E1A] border border-[#1E2A40] rounded-lg pl-9 pr-4 py-2 text-white text-sm placeholder:text-[#8899AA] focus:outline-none focus:border-primary transition-colors"
            />
          </div>
        </div>

        {/* Bot grid */}
        <div className="flex-1 overflow-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filtered.map((bot) => (
              <div
                key={bot.id}
                className={`flex flex-col rounded-lg overflow-hidden border transition-all ${
              loadedBot === bot.name
                    ? 'border-primary shadow-[0_0_12px_rgba(0,230,118,0.3)]'
                    : 'border-[#1E2A40] hover:border-primary/50'
                }`}
                style={{ background: 'linear-gradient(180deg, #0d1340 0%, #0a0e2e 100%)' }}
              >
                <div className="px-3 pt-3 pb-1">
                  <button
                    type="button"
                    onClick={() => setLoadedBot(bot.name)}
                    className="text-left text-[#8899AA] text-xs font-medium leading-snug line-clamp-2 min-h-[32px] hover:text-white"
                  >
                    {bot.name}
                  </button>
                </div>
                <div className="mx-3 my-2 rounded bg-[#060918] min-h-[80px] p-2 text-[10px] leading-relaxed text-slate-400">
                  {bot.ruleDescription}
                </div>
                <div className="p-2.5 flex flex-col gap-1.5 border-t border-[#1e2a40]">
                  <Link
                    href={`/dashboard/bot-builder?view=quick&bot=${encodeURIComponent(bot.name)}`}
                    onClick={() => setSelectedBot(toBotDefinition(bot))}
                    className="py-1.5 text-center text-xs font-semibold rounded-lg bg-surface border border-border text-white hover:border-primary/50 transition-colors"
                  >
                    Open in Builder
                  </Link>
                  <Link
                    href={bot.name === 'Texas Even Bot'
                      ? `/dashboard/bot-builder?view=quick&bot=${encodeURIComponent(bot.name)}`
                      : `/dashboard/auto-trader?bot=${encodeURIComponent(bot.name)}`}
                    onClick={() => setSelectedBot(toBotDefinition(bot))}
                    className="py-1.5 text-center text-xs font-bold rounded-lg bg-primary text-black hover:opacity-90 transition-all shadow-glow-sm"
                  >
                    {bot.name === 'Texas Even Bot' ? 'Configure & Run' : 'Open in Auto Trader'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
          {filtered.length === 0 && (
            <div className="text-center py-20">
              <p className="text-[#8899AA]">No bots found for &quot;{search}&quot;</p>
            </div>
          )}
        </div>
      </div>

      {/* Right panel */}
      {rightPanelOpen && (
        <div className="w-72 border-l border-[#1E2A40] bg-[#121829] flex flex-col shrink-0">
          <div className="border-b border-[#1E2A40] p-4">
            <p className="text-sm font-bold text-white">{selectedBot?.name ?? 'Select a bot'}</p>
            <p className="mt-1 text-xs text-[#8899AA]">
              {selectedBot ? `${selectedBot.marketLabel} · $${selectedBot.stake} base stake` : 'Choose a bot to see its launch details.'}
            </p>
            <button
              type="button"
              onClick={openSelectedBot}
              disabled={!selectedBot}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-bold text-black transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {selectedBot?.name === 'Texas Even Bot' ? 'Configure & Run' : 'Run Selected Bot'}
            </button>
          </div>

          <div className="flex-1 overflow-auto p-4">
            {selectedBot ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-300">{selectedBot.ruleDescription}</p>
                <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning">
                  This catalog page does not place trades. Launch the bot to open its Deriv runner; use a demo account while testing.
                </div>
              </div>
            ) : (
              <p className="text-center text-xs leading-relaxed text-[#8899AA]">
                Select a bot, then open its Deriv runner to start execution.
              </p>
            )}
          </div>
        </div>
      )}

      <button
        onClick={() => setRightPanelOpen(!rightPanelOpen)}
        className="absolute top-1/2 -translate-y-1/2 w-5 h-10 bg-[#1E2A40] border border-[#1E2A40] rounded-l flex items-center justify-center hover:bg-[#2a3a50] transition-all z-10"
        style={{ right: rightPanelOpen ? '288px' : '0' }}
      >
        <ChevronLeft className={`w-3 h-3 text-[#8899AA] transition-transform ${!rightPanelOpen ? 'rotate-180' : ''}`} />
      </button>

      {showDisclaimer && (
        <div className="fixed bottom-4 left-4 z-50">
          <div className="flex items-center gap-2 bg-warning text-black px-3 py-2 rounded-lg text-xs font-semibold shadow-lg">
            <AlertTriangle className="w-3.5 h-3.5" />Risk Disclaimer
            <button onClick={() => setShowDisclaimer(false)} className="ml-1 hover:opacity-70"><X className="w-3 h-3" /></button>
          </div>
        </div>
      )}
    </div>
  )
}
