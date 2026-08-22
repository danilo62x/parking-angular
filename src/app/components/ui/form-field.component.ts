import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ReactiveFormsModule, FormControl } from '@angular/forms';

const baseControl =
  'focus-ring w-full rounded-lg border bg-transparent px-3.5 py-2.5 text-sm text-body placeholder:text-muted disabled:opacity-50';

/**
 * Reactive-Forms field wrapper mirroring the React FormikField styling.
 * Renders label, the chosen control (text/select/textarea) bound to a
 * FormControl, plus error/hint text. Select children are projected via
 * <ng-content>.
 */
@Component({
  selector: 'app-form-field',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-1.5">
      @if (label && control_type !== 'checkbox') {
        <label [attr.for]="id" class="block text-sm font-medium text-heading">{{ label }}</label>
      }

      @switch (control_type) {
        @case ('select') {
          <select [id]="id" [formControl]="control" [class]="fieldClasses()">
            <ng-content />
          </select>
        }
        @case ('textarea') {
          <textarea
            [id]="id"
            [formControl]="control"
            [rows]="rows"
            [placeholder]="placeholder"
            [class]="fieldClasses()"
          ></textarea>
        }
        @case ('checkbox') {
          <label class="flex cursor-pointer items-center gap-2 text-sm text-body">
            <input
              type="checkbox"
              [id]="id"
              [formControl]="control"
              class="h-4 w-4 rounded border-themed accent-brand-500"
            />
            {{ checkboxLabel }}
          </label>
        }
        @default {
          <input
            [id]="id"
            [type]="type"
            [min]="min"
            [attr.maxlength]="maxLength"
            [formControl]="control"
            [placeholder]="placeholder"
            [class]="fieldClasses()"
          />
        }
      }

      @if (hasError()) {
        <p class="text-xs text-error-500">{{ errorText }}</p>
      } @else if (hint) {
        <p class="text-xs text-muted">{{ hint }}</p>
      }
    </div>
  `,
})
export class FormFieldComponent {
  @Input({ required: true }) control!: FormControl;
  @Input() label?: string;
  @Input() name = '';
  @Input() hint?: string;
  @Input() placeholder = '';
  @Input() type = 'text';
  @Input('control-type') control_type: 'input' | 'select' | 'textarea' | 'checkbox' = 'input';
  /** Rótulo ao lado da caixa, quando `control-type="checkbox"`. */
  @Input() checkboxLabel = '';
  @Input() maxLength?: number;
  /** Classes extras no controle (ex.: placa em caixa alta). */
  @Input() inputClass = '';
  @Input() rows = 3;
  @Input() min?: number | string;
  /** Already-resolved error message to show when the control is invalid + touched. */
  @Input() errorText = '';

  get id() {
    return `f-${this.name}`;
  }

  hasError() {
    return this.control && this.control.invalid && (this.control.touched || this.control.dirty);
  }

  fieldClasses() {
    return `${baseControl} ${this.hasError() ? 'border-error-500' : 'border-themed'} ${this.inputClass}`;
  }
}
