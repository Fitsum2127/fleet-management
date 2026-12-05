import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import i18n from '../i18n.js';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <p className="font-semibold">{i18n.t('common.somethingWrong')}</p>
        <p className="mt-1 break-words text-xs text-slate-400">{String(this.state.error.message || '')}</p>
        <button type="button" className="btn-primary mt-5" onClick={() => window.location.reload()}>
          {i18n.t('common.reload')}
        </button>
      </div>
    );
  }
}