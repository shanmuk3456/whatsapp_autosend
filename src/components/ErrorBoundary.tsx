import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in WhatsApp Reminder App:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center p-lg text-center">
          <div className="w-16 h-16 rounded-full bg-error-container/30 flex items-center justify-center text-error mb-lg">
            <span className="material-symbols-outlined text-[36px]">warning</span>
          </div>
          <h1 className="font-headline-md text-headline-md text-on-surface mb-sm">System Crash Encountered</h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-md mb-xl">
            An unexpected frontend error occurred: <code className="bg-surface-container px-2 py-1 rounded text-error text-xs font-mono">{this.state.error?.message}</code>
          </p>
          <button
            onClick={() => window.location.reload()}
            className="bg-primary text-on-primary hover:bg-on-primary-fixed-variant px-lg py-sm rounded-lg font-label-lg text-label-lg transition-all"
          >
            Reload Admin Panel
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
