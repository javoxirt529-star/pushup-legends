import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: unknown): void {
    // Report to Sentry if the SDK was loaded (no-op if DSN was not set)
    import('@sentry/react')
      .then((s) => {
        try {
          s.captureException(error, { contexts: { react: { info: String(info) } } });
        } catch {
          // ignore
        }
      })
      .catch(() => {
        // ignore
      });
    console.error('ErrorBoundary:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="setup-wrap">
          <div className="card text-center" style={{ padding: 36, maxWidth: 420 }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>😵</div>
            <h2 style={{ fontWeight: 800, marginBottom: 8 }}>Nimadir xato ketdi</h2>
            <div className="text-dim small mb-18">
              Ilovada kutilmagan xato yuz berdi. Sahifani qayta yuklang.
            </div>
            <button
              className="btn btn-primary btn-block"
              onClick={() => window.location.reload()}
            >
              QAYTA YUKLASH 🔄
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
