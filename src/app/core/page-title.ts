import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';

const BASE = 'Vaga Livre — Estacionamento';

/**
 * Coloca "<título traduzido> · <base>" no título da aba e mantém a sincronia
 * com o idioma ativo. Chamar de um contexto de injeção (campo/construtor).
 * Sem chave, usa só o título base.
 */
export function usePageTitle(titleKey?: string) {
  const transloco = inject(TranslocoService);
  const destroyRef = inject(DestroyRef);

  if (!titleKey) {
    document.title = BASE;
    return;
  }

  // selectTranslate espera o JSON do idioma carregar e reemite a cada troca de
  // idioma — translate() puro devolveria a própria chave no primeiro render.
  transloco
    .selectTranslate(titleKey)
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe((title) => {
      document.title = title ? `${title} · ${BASE}` : BASE;
    });
}

/** Título literal (já resolvido), para nomes vindos dos dados. */
export function setLiteralTitle(title: string) {
  document.title = title ? `${title} · ${BASE}` : BASE;
}
