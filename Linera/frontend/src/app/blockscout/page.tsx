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
        <div className="flex flex-col items-start justify-center w-full md:ml-[20%] ml-[5%] max-w-4xl">
          <h1 className="md:text-5xl text-3xl font-sans font-thin uppercase text-left mb-8 inline-block">
            <span className="bg-orange-400 px-2 rounded-md text-black shadow-md">
              BlockScout Visualizer
            </span>
          </h1>

          <div className="space-y-6 text-white w-full">
            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-xl font-bold mb-4">Blockchain Explorer Integration</h2>
              <p className="text-base mb-4 opacity-75">
                BlockScout provides a comprehensive view of all prediction market transactions, 
                market states, and user positions on the Linera network.
              </p>
              <p className="text-base opacity-75">
                Once markets are deployed, you'll be able to:
              </p>
              <ul className="list-disc list-inside space-y-2 text-sm mt-4">
                <li>View all market creation transactions</li>
                <li>Track trades and position changes in real-time</li>
                <li>Inspect market state snapshots at any block height</li>
                <li>Analyze price movements over time</li>
                <li>View oracle resolution events</li>
              </ul>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-xl font-bold mb-4">Status</h2>
              <p className="text-base text-orange-300">
                ⚠️ BlockScout integration pending - Contract deployment required
              </p>
              <p className="text-sm mt-2 opacity-75">
                Once the prediction market contract is deployed on Linera testnet, 
                BlockScout will automatically index all transactions and provide an explorer interface.
              </p>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-xl font-bold mb-4">What You'll See</h2>
              <div className="space-y-3 text-sm">
                <div className="bg-black/30 p-3 rounded">
                  <div className="font-semibold mb-1">Market Operations</div>
                  <div className="opacity-75 font-mono text-xs">- Initialize, Buy, Sell, Resolve</div>
                </div>
                <div className="bg-black/30 p-3 rounded">
                  <div className="font-semibold mb-1">Market State Queries</div>
                  <div className="opacity-75 font-mono text-xs">- Current prices, shares, liquidity</div>
                </div>
                <div className="bg-black/30 p-3 rounded">
                  <div className="font-semibold mb-1">Cross-Chain Effects</div>
                  <div className="opacity-75 font-mono text-xs">- Token transfers, notifications</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default page