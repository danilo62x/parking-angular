import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { noteToken } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';

/**
 * Notas de exemplo chegam como `#chave` e são traduzidas; o que o operador
 * digita aparece exatamente como digitou.
 */
@Component({
  selector: 'app-note-text',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ text() }}`,
})
export class NoteTextComponent {
  readonly note = input('');
  /** Prefixo do namespace i18n das notas semeadas. */
  readonly scope = input<'cash' | 'ticket'>('cash');
  readonly fallback = input('—');

  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected readonly text = computed(() => {
    this.lang();
    const note = this.note();
    if (!note) return this.fallback();
    const token = noteToken(note);
    return token ? this.transloco.translate(`${this.scope()}.notes.${token}`) : note;
  });
}
