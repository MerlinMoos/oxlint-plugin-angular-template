import { Component } from '@angular/core';

@Component({
  selector: 'app-disable-directive',
  template: `
    <!-- eslint-disable-next-line no-restricted-syntax -- a rule this plugin does not run -->
    <button>no type</button>
  `,
})
export class DisableDirectiveComponent {}
