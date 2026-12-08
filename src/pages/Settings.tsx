import { Download } from 'lucide-react';
import { Navigate, useOutletContext } from 'react-router-dom';

const apkUrl = 'https://github.com/freddmagalhaes/ponto/releases/latest/download/PontoApp.apk';

export default function Settings() {
  const isEmbedded = useOutletContext<boolean>();
  if (isEmbedded) return <Navigate to="/" replace />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Configurações</h1>
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-labelledby="android-app">
        <h2 id="android-app" className="text-lg font-semibold text-card-foreground">Aplicativo Android</h2>
        <p className="mt-1 text-sm text-muted-foreground">Instale ou atualize o PontoApp no seu celular Android.</p>
        <a
          href={apkUrl}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Download size={16} aria-hidden="true" />
          Baixar APK para Android
        </a>
      </section>
    </div>
  );
}
