'use client';

import React from 'react'
import Navbar from '../components/Navbar'

const page = () => {
  return (
    <div
      className="w-full min-h-screen bg-cover bg-center"
      style={{ backgroundImage: "url('/3d-abstract-wave-pattern-background/v882-kul-33.jpg')" }}
    >
      <Navbar />
      
      <section className="flex flex-col items-center justify-center p-8 min-h-screen pt-32">
        <div className="flex flex-col items-start justify-center w-full max-w-4xl mx-auto">
          <h1 className="md:text-5xl text-3xl font-sans font-thin uppercase text-left mb-8 inline-block">
            <span className="bg-orange-400 px-2 rounded-md text-black shadow-md">
              How It Works
            </span>
          </h1>

          <div className="space-y-8 text-white">
            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 bg-[#75bfcf] text-black px-2 inline-block">
                Step 1: Market Creation
              </h2>
              <p className="text-base leading-relaxed">
                Create a prediction market by initializing it with a liquidity parameter <code className="bg-black/30 px-1 rounded">b</code> (subsidy) 
                and the number of outcomes. For example, a Yes/No market has 2 outcomes. The market starts with equal prices for all outcomes (50/50 for binary markets).
              </p>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 bg-[#75bfcf] text-black px-2 inline-block">
                Step 2: Continuous LMSR Pricing
              </h2>
              <p className="text-base leading-relaxed mb-3">
                The LMSR formula automatically calculates prices based on current shares:
              </p>
              <div className="bg-black/30 p-4 rounded font-mono text-sm mb-3">
                p_i = e^(s_i/b) / Σ(e^(s_j/b))
              </div>
              <p className="text-base leading-relaxed">
                When a trader buys shares in an outcome, the price for that outcome increases while prices for other outcomes decrease. 
                The market maker always maintains liquidity - you can always buy or sell at the current price.
              </p>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 bg-[#75bfcf] text-black px-2 inline-block">
                Step 3: Trading
              </h2>
              <p className="text-base leading-relaxed">
                Users can buy shares in any outcome at any time. The cost of buying shares is calculated using the integral of the price function. 
                As more shares are purchased for a particular outcome, its price increases, making it more expensive to buy and more valuable to sell.
              </p>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 bg-[#75bfcf] text-black px-2 inline-block">
                Step 4: Resolution & Settlement
              </h2>
              <p className="text-base leading-relaxed">
                When the event occurs (or the market closes), an oracle determines the winning outcome. 
                Shareholders of the winning outcome receive a payout proportional to their holdings. 
                Shareholders of losing outcomes receive nothing.
              </p>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 bg-[#75bfcf] text-black px-2 inline-block">
                Why Linera?
              </h2>
              <ul className="list-disc list-inside space-y-2 text-base leading-relaxed">
                <li><strong>Microchain Architecture:</strong> Each user can have their own microchain for personal positions</li>
                <li><strong>Parallel Execution:</strong> Multiple markets can run simultaneously without bottlenecks</li>
                <li><strong>Real-time Updates:</strong> Instant price updates as trades execute</li>
                <li><strong>Low Latency:</strong> Near-instant transaction finality (~1ms)</li>
                <li><strong>WebAssembly:</strong> Contracts compile to WASM for fast, secure execution</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default page