import { useTranslation } from 'react-i18next';
import Modal from './Modal.jsx';

export default function ConfirmDialog({ open, title, message, confirmText, danger = false, loading = false, onConfirm, onCancel }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onCancel} disabled={loading}>
          {t('common.cancel')}
        </button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={loading}>
          {confirmText || t('common.confirm')}
        </button>
      </div>
    </Modal>
  );
}