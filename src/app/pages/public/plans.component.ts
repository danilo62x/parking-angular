import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { IconComponent } from '@app/components/ui/icon-base.component';
import { FormFieldComponent } from '@app/components/ui/form-field.component';
import { ParkingService } from '@app/core/services/parking.service';
import { UiService } from '@app/core/services/ui.service';
import { FAQ_KEYS, MONTHLY_PLANS } from '@app/core/data/mock';
import { isValidPlate } from '@app/core/data/query';
import { formatCurrency } from '@app/lib/format';
import { VEHICLE_TYPES } from '@app/lib/parking';
import { activeLang } from '@app/lib/lang';
import { usePlural } from '@app/lib/i18n';
import { usePageTitle } from '@app/core/page-title';
import type { VehicleType } from '@app/core/data/types';

const COMPARE_ROWS = ['spot', 'hours', 'guests', 'wash', 'cancel', 'support'] as const;

/** Quais planos contemplam cada linha do comparativo. */
const COMPARE_MATRIX: Record<(typeof COMPARE_ROWS)[number], Record<string, boolean>> = {
  spot: { moto: false, carro: false, fixa: true },
  hours: { moto: true, carro: true, fixa: true },
  guests: { moto: false, carro: true, fixa: true },
  wash: { moto: false, carro: false, fixa: true },
  cancel: { moto: true, carro: true, fixa: true },
  support: { moto: false, carro: true, fixa: true },
};

@Component({
  selector: 'app-plans-page',
  standalone: true,
  imports: [ReactiveFormsModule, TranslocoModule, IconComponent, FormFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8" *transloco="let t">
      <header class="mx-auto max-w-2xl text-center">
        <h1 class="text-title-sm font-bold text-heading">{{ t('plans.title') }}</h1>
        <p class="mt-2 text-sm text-muted">{{ t('plans.subtitle') }}</p>
      </header>

      <!-- Cartões de plano -->
      <div class="mt-10 grid gap-6 md:grid-cols-3">
        @for (plan of plans; track plan.id) {
          <div
            [class]="
              'surface-card relative flex flex-col rounded-2xl border p-6 ' +
              (plan.popular ? 'border-brand-500 shadow-theme-lg' : 'shadow-theme-sm')
            "
          >
            @if (plan.popular) {
              <span class="absolute -top-3 left-6 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-semibold text-white">
                {{ t('plans.popular') }}
              </span>
            }
            <span class="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-500 dark:bg-brand-500/15">
              <app-icon [name]="plan.icon" [size]="22" />
            </span>
            <h2 class="mt-4 text-lg font-semibold text-heading">{{ t('plans.items.' + plan.id + '.name') }}</h2>
            <p class="mt-1 text-sm text-muted">{{ t('plans.items.' + plan.id + '.desc') }}</p>
            <p class="mt-4 text-title-sm font-bold text-heading">
              {{ money(plan.price) }}
              <span class="ml-1 text-sm font-normal text-muted">{{ t('plans.perMonth') }}</span>
            </p>
            <ul class="mt-5 flex-1 space-y-2.5">
              @for (n of featureRange(plan.features); track n) {
                <li class="flex items-start gap-2 text-sm text-body">
                  <app-icon name="check-circle" [size]="16" class="mt-0.5 shrink-0 text-success-500" />
                  <span class="min-w-0">{{ t('plans.items.' + plan.id + '.f' + n) }}</span>
                </li>
              }
            </ul>
            <a
              href="#contratar"
              [class]="
                'mt-6 flex h-11 items-center justify-center rounded-lg text-sm font-medium transition ' +
                (plan.popular
                  ? 'bg-brand-500 text-white hover:bg-brand-600'
                  : 'border border-themed text-body hover:border-brand-500 hover:text-brand-600')
              "
            >
              {{ t('plans.subscribe') }}
            </a>
          </div>
        }
      </div>

      <!-- Comparativo -->
      <section class="mt-16">
        <h2 class="text-lg font-semibold text-heading">{{ t('plans.compareTitle') }}</h2>
        <div class="surface-card mt-4 overflow-hidden rounded-2xl border">
          <div class="overflow-x-auto">
            <table class="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr class="border-b border-themed text-xs text-muted uppercase">
                  <th class="px-4 py-3 font-medium">{{ t('plans.feature') }}</th>
                  @for (plan of plans; track plan.id) {
                    <th class="px-4 py-3 text-center font-medium">{{ t('plans.items.' + plan.id + '.name') }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of compareRows; track row) {
                  <tr class="border-b border-themed last:border-0">
                    <td class="px-4 py-3 text-body">{{ t('plans.compare.' + row) }}</td>
                    @for (plan of plans; track plan.id) {
                      <td class="px-4 py-3 text-center">
                        @if (has(row, plan.id)) {
                          <app-icon name="check-circle" [size]="18" class="mx-auto text-success-500" />
                        } @else {
                          <app-icon name="minus" [size]="18" class="mx-auto text-gray-300 dark:text-gray-600" />
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Contratação -->
      <section id="contratar" class="mt-16 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div class="surface-card min-w-0 rounded-2xl border p-6 shadow-theme-sm">
          <h2 class="text-lg font-semibold text-heading">{{ t('plans.formTitle') }}</h2>
          <p class="mt-1 mb-6 text-sm text-muted">{{ t('plans.formSubtitle') }}</p>

          <form [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2">
            <app-form-field name="name" [control]="form.controls.name" [label]="t('contact.name')" [errorText]="minError(form.controls.name, 3)" />
            <app-form-field name="email" type="email" [control]="form.controls.email" [label]="t('contact.email')" [errorText]="emailError()" />
            <app-form-field name="phone" [control]="form.controls.phone" [label]="t('contact.phone')" [errorText]="minError(form.controls.phone, 8)" />
            <app-form-field
              name="plate"
              [control]="form.controls.plate"
              [label]="t('yard.plate')"
              [maxLength]="7"
              inputClass="uppercase"
              [errorText]="plateError()"
            />
            <app-form-field name="type" control-type="select" [control]="form.controls.type" [label]="t('yard.vehicleType')">
              @for (vt of vehicleTypes; track vt) {
                <option [value]="vt">{{ t('vehicle.' + vt) }}</option>
              }
            </app-form-field>
            <app-form-field name="plan" control-type="select" [control]="form.controls.plan" [label]="t('plans.choosePlan')">
              @for (plan of plans; track plan.id) {
                <option [value]="plan.id">{{ t('plans.items.' + plan.id + '.name') }} — {{ money(plan.price) }}</option>
              }
            </app-form-field>
            <div class="sm:col-span-2">
              <app-form-field name="lotId" control-type="select" [control]="form.controls.lotId" [label]="t('plans.chooseLot')">
                @for (lot of parking.lots(); track lot.id) {
                  <option [value]="lot.id">{{ lot.name }}</option>
                }
              </app-form-field>
            </div>
            <div class="sm:col-span-2">
              <button
                type="submit"
                class="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 text-sm font-medium text-white transition hover:bg-brand-600 sm:w-auto sm:px-8"
              >
                <app-icon name="ticket" [size]="18" />
                {{ t('plans.submit') }}
              </button>
            </div>
          </form>
        </div>

        <!-- FAQ -->
        <aside class="min-w-0">
          <h2 class="text-lg font-semibold text-heading">{{ t('plans.faqTitle') }}</h2>
          <div class="mt-4 space-y-2">
            @for (key of faqKeys; track key) {
              <div class="surface-card overflow-hidden rounded-xl border">
                <button
                  type="button"
                  (click)="toggleFaq(key)"
                  [attr.aria-expanded]="openFaq() === key"
                  class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium text-heading"
                >
                  <span class="min-w-0">{{ t('plans.faq.' + key + '.q') }}</span>
                  <app-icon [name]="openFaq() === key ? 'chevron-up' : 'chevron-down'" [size]="16" class="shrink-0 text-muted" />
                </button>
                @if (openFaq() === key) {
                  <p class="border-t border-themed px-4 py-3 text-sm text-muted">{{ t('plans.faq.' + key + '.a') }}</p>
                }
              </div>
            }
          </div>
        </aside>
      </section>
    </div>
  `,
})
export class PlansPageComponent {
  protected parking = inject(ParkingService);
  private ui = inject(UiService);
  private fb = inject(FormBuilder);
  private transloco = inject(TranslocoService);
  private lang = activeLang();

  protected pl = usePlural();
  protected readonly plans = MONTHLY_PLANS;
  protected readonly faqKeys = FAQ_KEYS;
  protected readonly compareRows = COMPARE_ROWS;
  protected readonly vehicleTypes = VEHICLE_TYPES;
  protected readonly openFaq = signal<string | null>(FAQ_KEYS[0]);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.minLength(8)]],
    plate: ['', [Validators.required, (c: { value: string }) => (isValidPlate(c.value ?? '') ? null : { plate: true })]],
    type: ['carro' as VehicleType, Validators.required],
    plan: ['carro', Validators.required],
    lotId: [String(this.parking.lots()[0]?.id ?? 1), Validators.required],
  });

  constructor() {
    usePageTitle('plans.title');
  }

  protected money = (value: number) => formatCurrency(value, this.lang());

  protected has(row: (typeof COMPARE_ROWS)[number], planId: string) {
    return COMPARE_MATRIX[row][planId];
  }

  protected featureRange(count: number) {
    return Array.from({ length: count }, (_, i) => i + 1);
  }

  protected toggleFaq(key: string) {
    this.openFaq.update((current) => (current === key ? null : key));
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

  protected plateError() {
    const c = this.form.controls.plate;
    if (c.hasError('required')) return this.transloco.translate('validation.required');
    if (c.hasError('plate')) return this.transloco.translate('yard.errors.invalidPlate');
    return '';
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.ui.notifySuccess(this.transloco.translate('plans.formSuccess', { name: this.form.controls.name.value }));
    this.form.reset({
      name: '',
      email: '',
      phone: '',
      plate: '',
      type: 'carro',
      plan: 'carro',
      lotId: String(this.parking.lots()[0]?.id ?? 1),
    });
  }
}
