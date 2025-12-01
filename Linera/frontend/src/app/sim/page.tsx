'use client';

import React, { useState, useCallback } from 'react';
import Navbar from '../components/Navbar';

type MarketState = {
  question: string;
  outcomes: string[];
  prices: number[];
  shares: number[];
  b_current: number;
  status: string;
};

const page = () => {
  const [markets, setMarkets] = useState<Array<{ id: number; state: MarketState }>>([]);
  const [selectedMarket, setSelectedMarket] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Create-market form state
  const [question, setQuestion] = useState("");
  const [outcomesInput, setOutcomesInput] = useState("Yes,No");
  const [initialLiquidity, setInitialLiquidity] = useState("1000");
  const [bInitial, setBInitial] = useState("100");
  const [feeRate, setFeeRate] = useState("2");
  const [liquiditySensitivity, setLiquiditySensitivity] = useState("0.5");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [backendStatus, setBackendStatus] = useState<string>('Idle');
  const [backendError, setBackendError] = useState<string | null>(null);

  // Hook for fetching markets from contract
  const fetchMarkets = useCallback(async () => {
    const serviceUrl = process.env.NEXT_PUBLIC_LINERA_SERVICE_URL;
    if (!serviceUrl) {
      setBackendError(
        'NEXT_PUBLIC_LINERA_SERVICE_URL is not set. Point it to your linera service GraphQL endpoint.'
      );
      setBackendStatus('Service URL missing');
      return;
    }

    try {
      setIsLoading(true);
      setBackendStatus('Loading markets from GraphQL…');

      const query = `
        query {
          getAllMarkets {
            marketId
            question
            status
          }
        }
      `;

      const res = await fetch(serviceUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      });

      if (!res.ok) {
        throw new Error(`GraphQL HTTP error: ${res.status} ${res.statusText}`);
      }

      const json = await res.json();
      if (json.errors && json.errors.length > 0) {
        throw new Error(json.errors.map((e: any) => e.message).join('; '));
      }

      const list = (json.data?.getAllMarkets ?? []) as Array<{
        marketId: number;
        question: string;
        status: string;
      }>;

      const marketList = list.map((m) => ({
        id: m.marketId,
        state: {
          question: m.question,
          outcomes: [],
          prices: [],
          shares: [],
          b_current: 0,
          status: m.status,
        },
      }));

      setMarkets(marketList);
      setBackendError(null);
      setBackendStatus('Connected to Linera service.');
    } catch (err) {
      console.error('Failed to fetch markets via GraphQL:', err);
      setBackendError(
        err instanceof Error ? err.message : 'Failed to fetch markets via GraphQL.'
      );
      setBackendStatus('Failed to connect to Linera service.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Helper to calculate prices from shares
  const calculatePrices = (shares: number[], b: number, numOutcomes: number): number[] => {
    if (shares.length === 0) {
      return Array(numOutcomes).fill(1.0 / numOutcomes);
    }
    
    const sumExp = shares.reduce((sum, q) => sum + Math.exp(q / b), 0);
    return shares.map(q => {
      const expQ = Math.exp(q / b);
      return sumExp > 0 ? expQ / sumExp : 1.0 / numOutcomes;
    });
  };

  // Inform the user that trades must go through GraphQL/CLI for now
  const buySharesDisabled = useCallback(() => {
    alert(
      "Buying shares from the UI requires the Linera service to expose execute/process_operation. Please use the GraphQL console (linera service --port 8080) to submit BuyShares mutations for now."
    );
  }, []);

  // Create a new market via contract (disabled fallback message)
  const createMarket = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);
      setFormSuccess(null);

      try {
        const trimmedQuestion = question.trim();
        const outcomes = outcomesInput
          .split(",")
          .map((o) => o.trim())
          .filter((o) => o.length > 0);

        if (!trimmedQuestion) {
          setFormError("Please enter a market question.");
          return;
        }
        if (outcomes.length < 2) {
          setFormError("Please provide at least two comma-separated outcomes.");
          return;
        }

        const initialLiquidityNum = parseFloat(initialLiquidity);
        const bInitialNum = parseFloat(bInitial);
        const feeRateNum = parseFloat(feeRate);
        const liquiditySensitivityNum = parseFloat(liquiditySensitivity);

        if (
          Number.isNaN(initialLiquidityNum) ||
          Number.isNaN(bInitialNum) ||
          Number.isNaN(feeRateNum) ||
          Number.isNaN(liquiditySensitivityNum)
        ) {
          setFormError("One or more numeric fields are invalid.");
          return;
        }

        setIsLoading(true);

        const payload = {
          CreateMarket: {
            question: trimmedQuestion,
            outcomes,
            initial_liquidity: initialLiquidityNum,
            b_initial: bInitialNum,
            fee_rate: feeRateNum,
            liquidity_sensitivity: liquiditySensitivityNum,
          },
        };

        console.info("[OracleFlow] Creating market with payload:", payload);

        setFormError(
          "This build of the Linera frontend API only supports queries. Please use the GraphQL console to run the CreateMarket mutation."
        );
        console.info(
          "[OracleFlow] CreateMarket payload (run via GraphQL):",
          payload
        );
      } catch (err: any) {
        console.error("Failed to create market:", err);
        setFormError(err?.message || "Failed to create market.");
      } finally {
        setIsLoading(false);
      }
    },
    [
      question,
      outcomesInput,
      initialLiquidity,
      bInitial,
      feeRate,
      liquiditySensitivity,
      fetchMarkets,
    ]
  );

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
              Markets
            </span>
          </h1>

          <div className="space-y-6 text-white w-full">
            {/* Create Market */}
            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-xl font-bold mb-4">Create New Market</h2>
              <p className="text-sm opacity-75 mb-4">
                Spin up a new OracleFlow market using LS-LMSR pricing. This will send a transaction
                to your local Linera network.
              </p>
              <form onSubmit={createMarket} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Question</label>
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Will BTC close above $100k this year?"
                    className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">
                    Outcomes (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={outcomesInput}
                    onChange={(e) => setOutcomesInput(e.target.value)}
                    placeholder="Yes,No"
                    className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Initial Liquidity</label>
                    <input
                      type="number"
                      step="0.01"
                      value={initialLiquidity}
                      onChange={(e) => setInitialLiquidity(e.target.value)}
                      className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">b (initial subsidy)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={bInitial}
                      onChange={(e) => setBInitial(e.target.value)}
                      className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Fee rate (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={feeRate}
                      onChange={(e) => setFeeRate(e.target.value)}
                      className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Liquidity sensitivity
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={liquiditySensitivity}
                      onChange={(e) => setLiquiditySensitivity(e.target.value)}
                      className="w-full bg-black/40 border border-white/30 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#75bfcf]"
                    />
                  </div>
                </div>

                {(formError || backendError) && (
                  <p className="text-sm text-red-400 bg-red-900/30 border border-red-500/40 rounded px-3 py-2">
                    {formError || backendError}
                  </p>
                )}
                {formSuccess && (
                  <p className="text-sm text-green-300 bg-green-900/30 border border-green-500/40 rounded px-3 py-2">
                    {formSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled
                  className="px-4 py-2 bg-[#75bfcf] text-black rounded hover:bg-[#75bfcf]/80 transition-colors disabled:opacity-50"
                >
                  Create Market (use GraphQL)
                </button>
              </form>
            </div>

            <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
              <h2 className="text-xl font-bold mb-4">Status</h2>
              <p className="text-sm opacity-70 mb-4">{backendStatus}</p>
              {backendError && (
                <p className="text-sm text-red-300 mb-4">
                  {backendError}
                </p>
              )}
              {isLoading ? (
                <p className="text-base text-blue-300">Loading markets...</p>
              ) : markets.length > 0 ? (
                <>
                  <p className="text-base text-green-300 mb-4">
                    ✅ {markets.length} market(s) found
                  </p>
                  <button
                    onClick={fetchMarkets}
                    className="px-4 py-2 bg-[#75bfcf] text-black rounded hover:bg-[#75bfcf]/80 transition-colors"
                  >
                    Refresh Markets
                  </button>
                </>
              ) : (
                <>
                  <p className="text-base text-orange-300">
                    ⚠️ No markets found - Contract connection ready
                  </p>
                  <p className="text-sm mt-2 opacity-75">
                    The LS-LMSR contract is implemented. Connect to deployed contract to see markets.
                  </p>
                  <button
                    onClick={fetchMarkets}
                    className="mt-4 px-4 py-2 bg-[#75bfcf] text-black rounded hover:bg-[#75bfcf]/80 transition-colors"
                  >
                    Load Markets
                  </button>
                </>
              )}
            </div>

            {markets.length > 0 && (
              <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-6">
                <h2 className="text-xl font-bold mb-4">Active Markets</h2>
                <div className="space-y-4">
                  {markets.map((market) => (
                    <div key={market.id} className="bg-black/30 p-4 rounded">
                      <h3 className="font-semibold mb-2">{market.state.question}</h3>
                      <div className="space-y-2">
                        {market.state.outcomes.map((outcome, idx) => (
                          <div key={idx} className="flex justify-between items-center p-2 bg-black/20 rounded">
                            <span className="font-medium">{outcome}</span>
                            <span className="font-mono text-sm">
                              Price: {(market.state.prices[idx] * 100).toFixed(1)}%
                            </span>
                            <span className="font-mono text-xs opacity-75">
                              Shares: {market.state.shares[idx]?.toFixed(2) || '0.00'}
                            </span>
                            <button
                              onClick={buySharesDisabled}
                              className="px-3 py-1 bg-green-600 text-white rounded text-xs opacity-60 cursor-not-allowed"
                            >
                              Buy (GraphQL)
                            </button>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 text-xs opacity-50">
                        Market ID: {market.id} | b: {market.state.b_current.toFixed(2)} | Status: {market.state.status}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Example block removed per request */}
          </div>
        </div>
      </section>
    </div>
  )
}

export default page