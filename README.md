# Mini-ERP for a book and gift business

Open it: https://mo-badawi.github.io/mini-erp-for-book-business/

| Module | What it does |
| --- | --- |
| Inventory | Items (books, gifts, gift boxes, services), categories with their tax, stock movements, counts, import from Excel |
| Sales | Point of sale, customers, sales orders, shipments, invoices, payments, returns |
| Marketing | Offers: percentage, amount off, buy X get Y free, free delivery; automatic or by code, with results |
| Purchasing | Suppliers, purchase orders, receiving, what to reorder |
| Finance | Accounts, expenses, owner's money, profit and loss, reports |

A sales order reserves stock, a shipment takes it out, an invoice records what is owed, a payment settles it. Each step can be done in parts.

## Where the data is

On the website, records are saved in the browser you use, on that device only. Nothing is sent to a server or to this repository. Save a backup often (Settings, Save a backup), and use it to move to another device.

## For developers

Plain HTML, CSS and JavaScript, with no build step. Every push to `main` is tested and put online by GitHub Actions.

- `core.js`: the rules. Stock, money, debts and profit are all worked out from one list of entries
- `store.js`: saving and backups; `ui.js`, `pages.js`, `forms.js`: the screens; `start.js`: events; `demo.js`: example data
- `node test/core.test.js` checks the rules; `node test/ui.test.js work` runs a business in a browser (needs Playwright; other parts: `looks`, `phone`, `dark`, `claude`)
