import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Keep recovery clean without leaking internal stack traces
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#060b16] p-6 text-white">
          <div className="liquid-glass-strong w-full max-w-[340px] space-y-4 rounded-[30px] p-6 text-center">
            <h1 className="font-display text-lg font-bold">Something went wrong</h1>
            <p className="text-xs leading-relaxed text-white/70">
              EchoGlass hit an unexpected hiccup. Reload to jump right back into your music.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="accent-button h-11 w-full rounded-full text-sm font-semibold"
            >
              Reload EchoGlass
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
