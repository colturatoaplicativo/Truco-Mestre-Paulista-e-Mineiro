import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#121417] text-stone-100 flex flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-2xl font-extrabold text-amber-400">
            Ops! Algo saiu do esperado
          </h1>
          <p className="text-xs text-stone-400 mt-2 max-w-md">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 min-h-[46px] px-6 rounded-xl bg-emerald-500 text-stone-950 font-bold text-sm"
          >
            Recarregar Aplicativo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
