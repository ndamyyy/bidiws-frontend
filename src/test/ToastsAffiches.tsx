// Liste les toasts émis, pour que les tests puissent les vérifier.
import { useToast } from "../hooks/useToast";

export function ToastsAffiches() {
  const { toasts } = useToast();
  return (
    <ul aria-label="toasts">
      {toasts.map((t) => <li key={t.id}>{t.variant} : {t.message}</li>)}
    </ul>
  );
}
