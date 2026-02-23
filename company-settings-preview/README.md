# Company Settings - Preview

Standalone preview of the new Company Settings screen. **Not integrated** into the main IBMS project.

## How to test

1. Open `index.html` in your browser (double-click or drag into browser)
2. Or run a local server: `npx serve .` then visit http://localhost:3000

## Features

- **Left sidebar** with icons (Dashboard, Company, Settings, Billing, Reports)
- **Top navbar**: Search bar, Cancel, Save Changes (disabled until form changes)
- **2-column layout** (70% / 30%) — stacks on tablet/mobile
- **Company Branding**: Drag & drop logo upload, crop modal, preview, Remove
- **Business Information**: Company name, Address, City, Pincode, Phone, Email, Website (+ Add Field)
- **Tax Information**: GSTIN, PAN, Financial Year, Business Type
- Responsive design with breakpoints

## After approval

If the design looks good, this can be integrated into the main project's `company.js` and `styles.css`.
