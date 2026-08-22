import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslocoModule } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { isValidPlate, normalizePlate } from '@app/core/data/query';

/**
 * Campo de placa: normaliza para maiúsculas enquanto digita e valida os dois
 * formatos brasileiros (ABC1234 e ABC1D23).
 */
@Component({
  selector: 'app-plate-field',
  standalone: true,
  imports: [TranslocoModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-1.5" *transloco="let t">
      <label [attr.for]="id()" class="block text-sm font-medium text-heading">
        {{ label() ?? t('yard.plate') }}
      </label>
      <div class="relative">
        <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400">
          <app-icon name="barcode" [size]="18" />
        </span>
        <input
          [id]="id()"
          [value]="normalized()"
          inputmode="text"
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
          maxlength="7"
          [placeholder]="t('yard.platePlaceholder')"
          (input)="onInput($event)"
          [class]="
            'focus-ring h-11 w-full rounded-lg border bg-transparent pr-10 pl-10 font-mono text-base tracking-[0.2em] text-heading uppercase ' +
            (showError() ? 'border-error-500' : 'border-themed')
          "
        />
        @if (normalized().length > 0) {
          <span class="absolute top-1/2 right-3 -translate-y-1/2">
            <app-icon
              [name]="showError() ? 'alert-triangle' : valid() ? 'check-circle' : 'edit'"
              [size]="18"
              [class]="showError() ? 'text-error-500' : valid() ? 'text-success-500' : 'text-gray-400'"
            />
          </span>
        }
      </div>
      @if (showError()) {
        <p class="text-xs text-error-500">{{ error() || t('yard.errors.invalidPlate') }}</p>
      } @else {
        <p class="text-xs text-muted">{{ t('yard.plateHint') }}</p>
      }
    </div>
  `,
})
export class PlateFieldComponent {
  readonly value = input('');
  readonly label = input<string | undefined>(undefined);
  /** Mensagem de erro vinda de fora (placa já no pátio, por exemplo). */
  readonly error = input('');
  readonly id = input('plate');

  readonly valueChange = output<string>();

  protected readonly normalized = computed(() => normalizePlate(this.value()));
  protected readonly valid = computed(() => isValidPlate(this.normalized()));
  protected readonly showError = computed(() => {
    const touched = this.normalized().length >= 7;
    return Boolean(this.error()) || (touched && !this.valid());
  });

  protected onInput(event: Event) {
    const target = event.target as HTMLInputElement;
    const next = normalizePlate(target.value);
    target.value = next;
    this.valueChange.emit(next);
  }
}
