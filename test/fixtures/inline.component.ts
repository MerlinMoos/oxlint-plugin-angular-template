import { Component } from '@angular/core';

@Component({
  selector: 'app-inline',
  template: `
    <div>
      <button>no type</button>
      <input ([ngModel])="value" />
    </div>
  `,
})
export class InlineComponent {
  value = '';
}
