import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { FormFieldComponent } from '@app/components/ui/form-field.component';
import { ParkingService } from '@app/core/services/parking.service';
import { UiService } from '@app/core/services/ui.service';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';

const SUBJECTS = ['monthly', 'event', 'lost', 'billing', 'other'] as const;

@Component({
  selector: 'app-contact-page',
  standalone: true,
  imports: [ReactiveFormsModule, TranslocoModule, IconComponent, FormFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8" *transloco="let t">
      <header class="mx-auto max-w-2xl text-center">
        <h1 class="text-title-sm font-bold text-heading">{{ t('contact.title') }}</h1>
        <p class="mt-2 text-sm text-muted">{{ t('contact.subtitle') }}</p>
      </header>

      <div class="mt-10 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div class="surface-card min-w-0 rounded-2xl border p-6 shadow-theme-sm sm:p-8">
          <form [formGroup]="form" (ngSubmit)="submit()" class="grid gap-5 sm:grid-cols-2">
            <app-form-field
              name="name"
              [control]="form.controls.name"
              [label]="t('contact.name')"
              [errorText]="minError(form.controls.name, 3)"
            />
            <app-form-field
              name="email"
              type="email"
              [control]="form.controls.email"
              [label]="t('contact.email')"
              [errorText]="emailError()"
            />
            <app-form-field
              name="phone"
              [control]="form.controls.phone"
              [label]="t('contact.phone')"
              [errorText]="minError(form.controls.phone, 8)"
            />
            <app-form-field
              name="subject"
              control-type="select"
              [control]="form.controls.subject"
              [label]="t('contact.subject')"
            >
              @for (s of subjects; track s) {
                <option [value]="s">{{ t('contact.subjects.' + s) }}</option>
              }
            </app-form-field>
            <div class="sm:col-span-2">
              <app-form-field
                name="lotId"
                control-type="select"
                [control]="form.controls.lotId"
                [label]="t('contact.lot')"
              >
                @for (lot of parking.lots(); track lot.id) {
                  <option [value]="lot.id">{{ lot.name }}</option>
                }
              </app-form-field>
            </div>
            <div class="sm:col-span-2">
              <app-form-field
                name="message"
                control-type="textarea"
                [rows]="5"
                [control]="form.controls.message"
                [label]="t('contact.message')"
                [errorText]="minError(form.controls.message, 15)"
              />
            </div>
            <div class="sm:col-span-2">
              <app-form-field
                name="accept"
                control-type="checkbox"
                [control]="form.controls.accept"
                [checkboxLabel]="t('contact.accept')"
                [errorText]="acceptError()"
              />
            </div>
            <div class="sm:col-span-2">
              <button
                type="submit"
                class="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600 sm:w-auto sm:px-8"
              >
                <app-icon name="send" [size]="18" />
                {{ t('contact.submit') }}
              </button>
            </div>
          </form>
        </div>

        <aside class="min-w-0 space-y-4">
          @for (lot of parking.lots(); track lot.id) {
            <div class="surface-card rounded-2xl border p-5">
              <h2 class="text-sm font-semibold text-heading">{{ lot.name }}</h2>
              <ul class="mt-3 space-y-2 text-sm text-muted">
                <li class="flex items-start gap-2">
                  <app-icon name="map-pin" [size]="15" class="mt-0.5 shrink-0" />
                  <span class="min-w-0">{{ lot.address }} — {{ lot.city }}</span>
                </li>
                <li class="flex items-center gap-2">
                  <app-icon name="phone" [size]="15" class="shrink-0" />
                  {{ lot.phone }}
                </li>
                <li class="flex items-center gap-2">
                  <app-icon name="clock" [size]="15" class="shrink-0" />
                  {{ t('lots.hours', { open: lot.openTime, close: lot.closeTime }) }}
                </li>
              </ul>
            </div>
          }
        </aside>
      </div>
    </div>
  `,
})
export class ContactPageComponent {
  protected parking = inject(ParkingService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  private transloco = inject(TranslocoService);

  protected pl = usePlural();
  protected readonly subjects = SUBJECTS;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.minLength(8)]],
    subject: ['monthly', Validators.required],
    lotId: [String(this.parking.lots()[0]?.id ?? 1), Validators.required],
    message: ['', [Validators.required, Validators.minLength(15)]],
    accept: [false, Validators.requiredTrue],
  });

  constructor() {
    usePageTitle('contact.title');
  }

  protected minError(control: { hasError: (k: string) => boolean }, count: number) {
    if (control.hasError('required')) return this.transloco.translate('validation.required');
    if (control.hasError('minlength')) return this.transloco.translate(this.pl('validation.min', count), { count });
    return '';
  }

  protected emailError() {
    const c = this.form.controls.email;
    if (c.hasError('required')) return this.transloco.translate('validation.required');
    if (c.hasError('email')) return this.transloco.translate('validation.email');
    return '';
  }

  protected acceptError() {
    return this.transloco.translate('validation.accept');
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.ui.notifySuccess(this.transloco.translate('contact.success', { name: this.form.controls.name.value }));
    this.form.reset({
      name: '',
      email: '',
      phone: '',
      subject: 'monthly',
      lotId: String(this.parking.lots()[0]?.id ?? 1),
      message: '',
      accept: false,
    });
  }
}
