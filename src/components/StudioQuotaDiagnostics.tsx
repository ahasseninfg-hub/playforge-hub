interface StudioQuotaDiagnosticsProps {
  errorCode: string | null;
  failingPath: string | null;
}

export function StudioQuotaDiagnostics({ errorCode, failingPath }: StudioQuotaDiagnosticsProps) {
  return (
    <>
      {errorCode && <span className="ms-2 inline-flex rounded-full border border-current/20 px-2 py-0.5 font-mono text-[10px]">{errorCode}</span>}
      {failingPath && <span dir="ltr" className="ms-2 inline-flex max-w-full break-all rounded-full border border-current/20 px-2 py-0.5 font-mono text-[10px]">{failingPath}</span>}
    </>
  );
}