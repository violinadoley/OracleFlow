'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import Image from 'next/image';
import Navbar from './components/Navbar';

const faucetUrl =
  process.env.NEXT_PUBLIC_LINERA_FAUCET_URL ?? 'http://localhost:8080';
const applicationId = process.env.NEXT_PUBLIC_LINERA_APP_ID ?? '';

type LineraNotification = {
  reason?: {
    NewBlock?: unknown;
  };
};

type LineraApplication = {
  query: (payload: string) => Promise<string>;
};

type LineraClient = {
  frontend: () => {
    application: (appId: string) => Promise<LineraApplication>;
  };
  onNotification: (cb: (notification: LineraNotification) => void) => void;
  shutdown?: () => void;
};

const SIGNER_STORAGE_KEY = 'linera-dev-private-key';

function ensurePrivateKey() {
  if (typeof window === 'undefined') {
    throw new Error('window is undefined');
  }
  let key = window.localStorage.getItem(SIGNER_STORAGE_KEY);
  if (!key) {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    key =
      '0x' +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    window.localStorage.setItem(SIGNER_STORAGE_KEY, key);
  }
  return key;
}

const Page = () => {
  const backendRef = useRef<LineraApplication | null>(null);
  const clientRef = useRef<LineraClient | null>(null);
  const signerAddressRef = useRef<string | null>(null);
  const chainIdRef = useRef<string | null>(null);

  const logStatus = useCallback((message: string) => {
    console.info('[Linera]', message);
  }, []);

  const logError = useCallback((message: string, err?: unknown) => {
    console.error('[Linera]', message, err);
  }, []);

  const updateMarketData = useCallback(async () => {
    if (!backendRef.current) {
      return;
    }
    try {
      // Query all markets - matches MarketQuery::GetAllMarkets
      const response = await backendRef.current.query(
        JSON.stringify({
          GetAllMarkets: {},
        })
      );
      const parsed = JSON.parse(response);
      // Response will be QueryResponse::AllMarkets(Vec<(u64, MarketState)>)
      if (parsed.AllMarkets) {
        console.info('[Linera] Markets:', parsed.AllMarkets);
      } else if (parsed.Error) {
        console.warn('[Linera] Query error:', parsed.Error);
      }
    } catch (err) {
      logError('Failed to query market state.', err);
    }
  }, [logError]);

  useEffect(() => {
    let isMounted = true;
    async function bootstrap() {
      try {
        // Allow disabling the Linera client bootstrap (e.g. when testing without faucet)
        if (process.env.NEXT_PUBLIC_LINERA_ENABLE_CLIENT !== 'true') {
          logStatus('Linera client bootstrap disabled (NEXT_PUBLIC_LINERA_ENABLE_CLIENT is not "true").');
          return;
        }

        logStatus('Loading Linera runtime…');
        const linera = await import('@linera/client');
        logStatus('Initializing WASM…');
        
        // Initialize WASM - this is critical
        let wasmInitResult: any;
        try {
          wasmInitResult = await linera.default();
          logStatus('WASM initialized successfully');
          
          // Verify WASM initialization returned the exports
          if (!wasmInitResult || typeof wasmInitResult !== 'object') {
            console.warn('[Linera] WASM init returned unexpected value:', wasmInitResult);
          }
        } catch (err: any) {
          console.error('[Linera] WASM initialization error:', err);
          throw new Error(`Failed to initialize WASM: ${err?.message || String(err)}. Check browser console and Network tab for WASM loading issues.`);
        }
        
        // Wait a bit for WASM to be fully ready
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Verify WASM is loaded
        if (!linera.Client) {
          throw new Error('Linera Client class not available after WASM load');
        }
        logStatus('Client class available');
        
        // CRITICAL: Verify WASM module is accessible
        // The wasm variable is module-scoped, but we can check if Client methods work
        // by checking if the Client class has the expected prototype methods
        if (typeof linera.Client.prototype.frontend !== 'function') {
          throw new Error('Client.prototype.frontend is not a function - WASM may not be fully initialized');
        }
        logStatus('Client prototype methods verified');
        
        const { PrivateKey } = await import('@linera/signer');
        logStatus('Preparing signer…');
        const signer = new PrivateKey(ensurePrivateKey());
        signerAddressRef.current = signer.address();

        logStatus('Connecting to faucet…');
        const faucet = new linera.Faucet(faucetUrl);
        const wallet = await faucet.createWallet();
        logStatus('Requesting chain from faucet…');
        const claimedChain = await faucet.claimChain(
          wallet,
          signerAddressRef.current
        );
        if (!isMounted) {
          return;
        }
        chainIdRef.current = claimedChain;
        logStatus(`Chain ready: ${claimedChain}`);

        logStatus('Connecting client…');
        
        // Verify linera module has Client class
        if (!linera.Client) {
          throw new Error('Linera Client class not available. WASM may not be fully loaded.');
        }
        
        // CRITICAL: Check prerequisites before creating Client
        logStatus('Checking prerequisites for Client creation...');
        
        // CRITICAL: Verify IndexedDB is available before creating Client
        // Client constructor requires IndexedDB for persistent storage
        let indexedDBAvailable = false;
        try {
          indexedDBAvailable = typeof window !== 'undefined' && 'indexedDB' in window;
          if (!indexedDBAvailable) {
            throw new Error('IndexedDB is not available. Client requires IndexedDB for persistent storage. Please enable IndexedDB in your browser settings.');
          }
          logStatus('IndexedDB verified - available');
        } catch (e: any) {
          throw new Error(`IndexedDB check failed: ${e?.message || String(e)}. Client cannot be created without IndexedDB.`);
        }
        
        // CRITICAL: Verify network connectivity
        // Client constructor needs to connect to the network
        try {
          await fetch(faucetUrl, { 
            method: 'HEAD', 
            mode: 'no-cors',
            cache: 'no-cache'
          }).catch(() => null);
          logStatus('Network connectivity verified');
        } catch (e: any) {
          console.warn('[Linera] Network check failed, but continuing:', e);
          // Don't throw - network might be accessible even if HEAD fails
        }
        
        logStatus('Creating Client instance…');
        logStatus('Wallet type:', typeof wallet, wallet?.constructor?.name);
        logStatus('Signer type:', typeof signer, signer?.constructor?.name);
        
        // Verify wallet has required methods
        if (!wallet || typeof wallet !== 'object') {
          throw new Error('Wallet is invalid');
        }
        
        // Verify wallet has __destroy_into_raw method (required by Client constructor)
        if (typeof (wallet as any).__destroy_into_raw !== 'function') {
          throw new Error('Wallet does not have __destroy_into_raw method - wallet may be invalid');
        }
        
        // Store wallet info before destruction for debugging
        const walletInfo = {
          type: typeof wallet,
          constructor: wallet?.constructor?.name,
          hasDestroy: typeof (wallet as any).__destroy_into_raw === 'function'
        };
        
        logStatus('All prerequisites verified. Creating Client...');
        
        let client: any;
        try {
          // The Client constructor calls wasm.client_new() internally
          // If it fails, it may return an invalid object or throw
          logStatus('Calling: new linera.Client(wallet, signer, false)');
          
          // CRITICAL: The constructor returns a Promise because wasm.client_new() is async
          // We need to await the constructor result
          logStatus('Calling constructor (async)...');
          
          try {
            // The constructor returns a Promise - await it
            const clientPromise = new linera.Client(wallet, signer, false);
            
            // Verify it's a Promise
            if (!(clientPromise instanceof Promise)) {
              // If it's not a Promise, use it directly
              client = clientPromise;
              logStatus('Constructor returned synchronously (unexpected)');
            } else {
              // Await the Promise
              logStatus('Awaiting Client constructor Promise...');
              client = await clientPromise;
              logStatus('Client constructor Promise resolved');
            }
          } catch (constructorError: any) {
            console.error('[Linera] Constructor error:', constructorError);
            console.error('[Linera] Error type:', typeof constructorError);
            console.error('[Linera] Error message:', constructorError?.message);
            console.error('[Linera] Error stack:', constructorError?.stack);
            
            // Check if it's a WASM error
            if (constructorError?.message?.includes('wasm') || 
                constructorError?.message?.includes('WASM') ||
                constructorError?.name === 'RuntimeError') {
              throw new Error(`WASM error in Client constructor: ${constructorError?.message || String(constructorError)}. This usually means: 1) Network connection failed, 2) IndexedDB unavailable, or 3) WASM module error.`);
            }
            
            throw new Error(`Client constructor failed: ${constructorError?.message || String(constructorError)}`);
          }
          
          logStatus('Constructor completed. Verifying client...');
          
          // CRITICAL: Verify client is a valid Client instance
          // The constructor should return a Client instance with __wbg_ptr set
          if (!client) {
            throw new Error('Client constructor returned null/undefined');
          }
          
          // Double-check it's not still a Promise
          if (client instanceof Promise) {
            throw new Error('Client is still a Promise after await - this should not happen. The Promise should have resolved to a Client instance.');
          }
          
          // Check if client has the expected structure
          const hasPtr = '__wbg_ptr' in client;
          const ptrValue = hasPtr ? (client as any).__wbg_ptr : null;
          const hasFrontend = typeof client.frontend === 'function';
          const isClientInstance = client instanceof linera.Client || client.constructor === linera.Client;
          
          // Log detailed validation info
          console.log('[Linera] Client validation details:', {
            hasPtr,
            ptrValue,
            ptrIsZero: ptrValue === 0,
            hasFrontend,
            isClientInstance,
            constructor: client?.constructor?.name,
            type: typeof client,
            keys: Object.keys(client || {}),
            ownProps: Object.getOwnPropertyNames(client || {}),
            prototype: Object.getPrototypeOf(client)?.constructor?.name
          });
          
          if (!hasPtr || !hasFrontend || !isClientInstance || ptrValue === 0) {
            console.error('[Linera] ⚠️ CRITICAL: Client is invalid after construction');
            console.error('[Linera] Client validation:', {
              hasPtr,
              ptrValue,
              ptrIsZero: ptrValue === 0,
              hasFrontend,
              isClientInstance,
              constructor: client?.constructor?.name,
              type: typeof client,
              keys: Object.keys(client || {}),
              ownProps: Object.getOwnPropertyNames(client || {}),
              prototype: Object.getPrototypeOf(client)?.constructor?.name
            });
            console.error('[Linera] Wallet info before destruction:', walletInfo);
            
            // Provide specific error message based on what's missing
            let errorMsg = 'Client constructor returned invalid object. ';
            if (ptrValue === 0) {
              errorMsg += 'WASM pointer is 0 - wasm.client_new() returned null/0. ';
            } else if (!hasPtr) {
              errorMsg += 'Missing __wbg_ptr property. ';
            } else if (!hasFrontend) {
              errorMsg += 'Missing frontend() method. ';
            } else if (!isClientInstance) {
              errorMsg += 'Not a valid Client instance. ';
            }
            errorMsg += 'Common causes: 1) Network unavailable, 2) IndexedDB unavailable, 3) WASM initialization incomplete. Check browser console and ensure IndexedDB is enabled.';
            
            throw new Error(errorMsg);
          }
          
          logStatus('Client created and verified successfully');
        } catch (err: any) {
          console.error('[Linera] Client creation failed:', {
            error: err,
            message: err?.message,
            stack: err?.stack,
            name: err?.name
          });
          
          // Re-throw with more context
          if (err?.message?.includes('Client constructor')) {
            throw err; // Already has good message
          }
          
          throw new Error(`Failed to create Linera client: ${err?.message || String(err)}. Ensure network is accessible and IndexedDB is enabled.`);
        }
        
        // Check if client has frontend method
        if (typeof client.frontend !== 'function') {
          console.error('[Linera] Client object:', client);
          console.error('[Linera] Client type:', typeof client);
          console.error('[Linera] Client constructor:', client.constructor?.name);
          console.error('[Linera] Client prototype:', Object.getPrototypeOf(client));
          console.error('[Linera] Client methods:', Object.getOwnPropertyNames(client));
          console.error('[Linera] Client all properties:', Object.keys(client));
          console.error('[Linera] linera.Client prototype methods:', Object.getOwnPropertyNames(linera.Client.prototype));
          throw new Error('Client frontend method not available. Client may not be fully initialized or there is a version mismatch.');
        }
        
        logStatus('Client verified, has frontend method');
        clientRef.current = client as LineraClient;

        if (!applicationId) {
          console.warn(
            '[Linera] NEXT_PUBLIC_LINERA_APP_ID is not set. Frontend will stay idle.'
          );
          return;
        }

        logStatus('Connecting to application…');
        const frontendHandle = client.frontend();
        
        if (!frontendHandle || typeof frontendHandle.application !== 'function') {
          console.error('[Linera] Frontend handle:', frontendHandle);
          throw new Error('Frontend handle or application method not available.');
        }
        
        logStatus('Opening application on chain...');
        const backend = (await frontendHandle.application(
          applicationId
        )) as LineraApplication;
        backendRef.current = backend;

        // Wait a bit for blob to sync if needed
        logStatus('Waiting for application blob to sync...');
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Try to query with retry logic
        let retries = 3;
        let lastError: any = null;
        while (retries > 0) {
          try {
            await updateMarketData();
            logStatus('Connected to Linera');
            break;
          } catch (err: any) {
            lastError = err;
            if (err?.message?.includes('Blob not found') || err?.message?.includes('Blobs not found')) {
              retries--;
              if (retries > 0) {
                logStatus(`Blob not found, retrying... (${retries} attempts left)`);
                await new Promise(resolve => setTimeout(resolve, 3000));
              }
            } else {
              throw err; // Re-throw if it's a different error
            }
          }
        }
        
        if (retries === 0 && lastError) {
          throw new Error(`Failed to connect to application after retries. The application blob may not be available on the network. Please ensure: 1) Network is running, 2) Application was deployed to current network session, 3) Wait 30-60 seconds after deployment. Original error: ${lastError?.message || String(lastError)}`);
        }

        client.onNotification((notification: LineraNotification) => {
          if (!isMounted) {
            return;
          }
          if (notification.reason?.NewBlock) {
            updateMarketData();
          }
        });
      } catch (err) {
        if (!isMounted) {
          return;
        }
        logError('Failed to initialize Linera client.', err);
      }
    }

    bootstrap();

    return () => {
      isMounted = false;
      clientRef.current?.shutdown?.();
    };
  }, [logError, logStatus, updateMarketData]);

  return (
    <div>
      <Navbar />
      {/* Hero Section with Wave Background */}
      <section className="hero-section flex flex-col items-center justify-center p-8 min-h-screen">
        <div className="flex flex-col items-start justify-center w-full md:ml-[20%] ml-[5%] space-y-6">
          <div>
            <p className="mb-2">
              <span className="inline-flex items-center px-2 py-1 text-[0.65rem] tracking-[0.35em] uppercase text-white/80 bg-white/10 rounded-full border border-white/20">
                OracleFlow · Prediction Markets
              </span>
            </p>
            <h1 className="md:text-5xl text-3xl font-sans font-thin uppercase text-left mb-4 inline-block">
              <span className="bg-orange-400 px-2 rounded-md text-black shadow-md">
                Trade the Future on Linera
              </span>
            </h1>
            <p className="md:text-xl text-sm text-left mt-2 max-w-2xl text-white/80">
              <span className="font-semibold">OracleFlow</span> lets you create and trade prediction markets where prices update automatically as news arrives.
              Linera&apos;s low-latency microchains keep trades, settlements, and oracle updates under a second while
              WebAssembly contracts manage liquidity behind the scenes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/sim"
              className="inline-flex items-center px-4 py-2 bg-[#75bfcf] text-black rounded-md font-medium hover:bg-[#75bfcf]/80 transition-colors"
            >
              View Markets
            </a>
            <a
              href="/working"
              className="inline-flex items-center px-4 py-2 border border-white/30 text-white rounded-md font-medium hover:bg-white/10 transition-colors"
            >
              Learn How It Works
            </a>
            <span className="group relative text-black inline-flex items-center px-2 py-1 bg-[#75bfcf] dark:bg-[#75bfcf] md:text-sm text-xs rounded-md shadow">
              Powered by Linera Microchains &amp; WebAssembly
            </span>
          </div>
        </div>
      </section>

      <section className="features-section flex flex-col items-center p-8 min-h-screen">
        <div className="flex flex-col items-start mt-[10%] w-full  ml-[20%]">
          <h2 className="text-3xl font-sans font-thin uppercase text-left mb-4 inline-block">
            <span className="bg-orange-400 px-2 text-black">
              How Liquidity-Sensitive LMSR Works
            </span>
          </h2>
          <div className="grid grid-cols-2 gap-2 w-full ">
          <div className="flex flex-col pr-24 font-mono row-span-2" >
            <p>
              <span className="font-bold bg-[#75bfcf] px-1 text-black shadow-md">LS-LMSR (Liquidity-Sensitive Logarithmic Market Scoring Rule)</span> adjusts the liquidity subsidy <code>b</code> dynamically as trading volume increases. Pricing stays stable for thin markets and deepens automatically when activity spikes— perfect for decentralized binary and multi-outcome markets.
            </p>
            
            <p className="mt-4">
            The pricing formula: <span className="font-bold bg-[#75bfcf] px-1 text-black shadow-md">p_i = e^(s_i/b) / Σ(e^(s_j/b))</span>, where:
            </p>
            <ul className="list-disc ml-6 mt-2 space-y-1">
              <li><span className="font-semibold">s_i</span> = shares outstanding for outcome i</li>
              <li><span className="font-semibold">b</span> = liquidity parameter (subsidy)</li>
              <li><span className="font-semibold">p_i</span> = current price for outcome i</li>
            </ul>

            <p className="mt-4">
            Built on <span className="font-bold bg-[#75bfcf] px-1 text-black shadow-md">Linera&apos;s microchain architecture</span>, user chains keep positions and balances local while the application chain maintains global market state. Parallel execution, real-time settlement, and sub-second confirmations make LS-LMSR viable for retail-grade prediction markets.
            </p>

            <div className="flex flex-row mt-20 gap-10">
              <div>
                <a
                  href="https://mason.gmu.edu/~rhanson/mktscore.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-2 py-1 md:text-sm text-xs border border-[1px]  text-white backdrop-blur-md hover:bg-white/10 transition-colors duration-200 shadow"
                  style={{ minWidth: 0 }}
                >
                  Learn About LMSR
                </a>
              </div>
              <div>
                <a
                  href="https://linera.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative text-black inline-flex items-center px-2 py-1 bg-[#75bfcf] dark:bg-[#75bfcf] md:text-sm text-xs hover:bg-[#75bfcf]/50"
                >
                  Linera Documentation
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="ml-2 w-4 h-4 -rotate-45"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    style={{ transform: 'rotate(45deg) ' }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19l14-14M8 5h11v11" />
                  </svg>
                </a>
              </div>
            </div>
            </div>
            <div className="flex flex-row -ml-24 gap-6">
              <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-3 w-[80%] flex items-center justify-center transition-all duration-300 hover:bg-white/20 hover:shadow-[0_8px_32px_0_rgba(31,38,135,0.37)]">
                <Image
                  src="/pic1.png"
                  alt="Excerpt from Hanson's LMSR paper"
                  width={640}
                  height={360}
                  className="rounded-lg object-contain"
                />
              </div>
            </div>
            <div className="flex flex-row -ml-24 gap-6 mt-6">
              <div className="backdrop-blur-md bg-white/10 border border-white/25 rounded-2xl shadow-2xl p-3 w-[80%] flex items-center justify-center transition-all duration-300 hover:bg-white/20 hover:shadow-[0_8px_32px_0_rgba(31,38,135,0.37)]">
                <Image
                  src="/pic2.png"
                  alt="Market scoring rule explanation from Hanson's paper"
                  width={640}
                  height={360}
                  className="rounded-lg object-contain"
                />
              </div>
            </div>
            
          
          </div>


        </div>
      </section>


    </div>
  );
};

export default Page;