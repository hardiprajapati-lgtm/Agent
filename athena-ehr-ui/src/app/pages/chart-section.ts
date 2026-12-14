import { Component, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ChartItem } from '../core/athena.models';
import { firstError } from '../core/patient.validators';

export interface Field { key: string; label: string; required?: boolean; options?: string[]; pattern?: RegExp; patternMsg?: string; max?: number }

/** Reusable card: list of rows with Add / Edit / Remove and an inline validated form. */
@Component({
  selector: 'app-chart-section',
  imports: [ReactiveFormsModule],
  template: `
    <div class="card">
      <h3 class="row" style="justify-content:space-between;align-items:center">
        <span>{{ title() }}</span>
        <button class="ghost" type="button" (click)="startAdd()" [disabled]="form()">+ Add</button>
      </h3>
      @for (row of items(); track row[idKey()]) {
        <div class="row" style="justify-content:space-between;align-items:center;padding:4px 0">
          <div>{{ row[fields()[0].key] }}
            @for (f of fields().slice(1); track f.key) { @if (row[f.key]) { <span class="muted"> · {{ row[f.key] }}</span> } }
          </div>
          <span>
            <button class="ghost" type="button" (click)="startEdit(row)" [disabled]="form()">Edit</button>
            <button class="ghost" type="button" (click)="remove.emit(row[idKey()])" [disabled]="form()">Remove</button>
          </span>
        </div>
      } @empty { <span class="muted">None</span> }

      @if (form(); as f) {
        <form [formGroup]="f" (ngSubmit)="submit()" style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px">
          <div class="grid">
            @for (fd of fields(); track fd.key) {
              <label>{{ fd.label }}{{ fd.required ? ' *' : '' }}
                @if (fd.options) {
                  <select [formControlName]="fd.key">@for (o of fd.options; track o) { <option [value]="o">{{ o }}</option> }</select>
                } @else {
                  <input [formControlName]="fd.key" [class.invalid]="err(fd.key)" />
                }
                <span class="err">{{ err(fd.key) }}</span>
              </label>
            }
          </div>
          <button>{{ editingId() ? 'Save' : 'Add' }}</button>
          <button class="ghost" type="button" (click)="cancel()">Cancel</button>
        </form>
      }
    </div>
  `,
})
export class ChartSection {
  title = input.required<string>();
  items = input.required<ChartItem[]>();
  idKey = input.required<string>();
  fields = input.required<Field[]>();
  save = output<ChartItem>();
  remove = output<string>();

  form = signal<FormGroup | null>(null);
  editingId = signal('');

  err(key: string) {
    const c = this.form()?.get(key) ?? null;
    if (c?.errors?.['pattern']) return c.touched ? (this.fields().find((f) => f.key === key)?.patternMsg ?? 'Invalid value') : null;
    return firstError(c);
  }
  private build(row: ChartItem = {}) {
    const g: Record<string, FormControl> = {};
    for (const f of this.fields()) {
      const v: ValidatorFn[] = [];
      if (f.required) v.push(Validators.required);
      if (f.max) v.push(Validators.maxLength(f.max));
      if (f.pattern) v.push(Validators.pattern(f.pattern));
      g[f.key] = new FormControl(row[f.key] ?? f.options?.[0] ?? '', { nonNullable: true, validators: v });
    }
    this.form.set(new FormGroup(g));
  }
  startAdd() { this.editingId.set(''); this.build(); }
  startEdit(row: ChartItem) { this.editingId.set(row[this.idKey()]); this.build(row); }
  cancel() { this.form.set(null); }
  submit() {
    const f = this.form()!;
    f.markAllAsTouched();
    if (f.invalid) return;
    const trimmed = Object.fromEntries(Object.entries(f.getRawValue() as ChartItem).map(([k, v]) => [k, v.trim()]));
    this.save.emit({ ...trimmed, ...(this.editingId() ? { [this.idKey()]: this.editingId() } : {}) });
    this.form.set(null);
  }
}
