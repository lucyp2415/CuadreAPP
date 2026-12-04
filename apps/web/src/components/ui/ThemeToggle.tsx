import { Moon, Sun } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useTema } from '../../lib/theme';

export function ThemeToggle({ className }: { className?: string }) {
  const tema = useTema((s) => s.tema);
  const alternar = useTema((s) => s.alternar);
  const oscuro = tema === 'oscuro';

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      className={cn(
        'flex h-12 w-12 items-center justify-center rounded-md border border-line-strong text-ink transition hover:bg-surface-sunken',
        className,
      )}
    >
      {oscuro ? (
        <Sun size={24} strokeWidth={1.75} aria-hidden />
      ) : (
        <Moon size={24} strokeWidth={1.75} aria-hidden />
      )}
    </button>
  );
}
