import { useEffect, useRef, useState } from "react";

type LineraApplication = {
  query: (payload: string) => Promise<string>;
  execute?: (payload: string) => Promise<string>;
};

type LineraClient = {
  frontend: () => {
    application: (appId: string) => Promise<LineraApplication>;
  };
  shutdown?: () => void;
};

const SIGNER_STORAGE_KEY = "linera-dev-private-key";

function ensurePrivateKey() {
  if (typeof window === "undefined") {
    throw new Error("window is undefined");
  }
  let key = window.localStorage.getItem(SIGNER_STORAGE_KEY);
  if (!key) {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    key =
      "0x" +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    window.localStorage.setItem(SIGNER_STORAGE_KEY, key);
  }
  return key;
}

export function useLineraBackend() {
  const [status, setStatus] = useState<string>("Initializing Linera client…");
  const [error, setError] = useState<string | null>(null);
  const backendRef = useRef<LineraApplication | null>(null);
  const clientRef = useRef<LineraClient | null>(null);
  const faucetUrl =
    process.env.NEXT_PUBLIC_LINERA_FAUCET_URL ?? "http://localhost:8080";
  const applicationId = process.env.NEXT_PUBLIC_LINERA_APP_ID ?? "";

  useEffect(() => {
    let isMounted = true;

    async function bootstrap() {
      try {
        if (!applicationId) {
          setStatus(
            "NEXT_PUBLIC_LINERA_APP_ID not set. Frontend will stay idle."
          );
          setError(
            "NEXT_PUBLIC_LINERA_APP_ID is missing. Add it to .env.local to connect."
          );
          return;
        }

        setStatus("Loading Linera runtime…");
        const linera: any = await import("@linera/client");

        // Ensure WASM module is initialized before using Faucet/Client
        if (typeof linera.default === "function") {
          await linera.default();
        }

        const { PrivateKey } = await import("@linera/signer");

        setStatus("Preparing signer…");
        const signer = new PrivateKey(ensurePrivateKey());

        setStatus("Requesting chain from faucet…");
        const faucet = new (linera as any).Faucet(faucetUrl);
        const wallet = await faucet.createWallet();
        await faucet.claimChain(wallet, signer.address());

        setStatus("Creating Linera client…");
        const maybeClient: any = new (linera as any).Client(
          wallet,
          signer,
          false
        );
        const client =
          maybeClient instanceof Promise
            ? await maybeClient
            : (maybeClient as LineraClient);
        clientRef.current = client;

        setStatus("Connecting to application frontend handle…");
        const frontendHandle = client.frontend();
        const application = (await frontendHandle.application(
          applicationId
        )) as LineraApplication;

        const backend: LineraApplication = {
          query: (payload: string) => application.query(payload),
          execute: application.execute
            ? (payload: string) => application.execute!(payload)
            : undefined,
        };

        if (!isMounted) {
          return;
        }

        backendRef.current = backend;
        setStatus("Connected to Linera backend.");
        setError(null);
      } catch (err: any) {
        console.error("[OracleFlow] useLineraBackend error:", err);
        if (isMounted) {
          setError(
            err?.message ||
              "Failed to connect to Linera backend. Check network and APP_ID."
          );
          setStatus("Failed to connect to Linera backend.");
        }
      }
    }

    bootstrap();

    return () => {
      isMounted = false;
      if (clientRef.current && typeof clientRef.current.shutdown === "function") {
        clientRef.current.shutdown();
      }
    };
  }, [faucetUrl, applicationId]);

  return {
    backend: backendRef.current,
    status,
    error,
  };
}

