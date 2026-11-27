import { createInvoice } from '@/lib/actions/invoices';
import { loadArData } from '@/lib/ar/load';
import { pageContext } from '@/lib/page';
import { InvoiceForm } from '@/components/forms/InvoiceForm';
import { Card, PageTitle } from '@/components/ui';

export default async function NewInvoicePage(props: PageProps<'/invoices/new'>) {
  const ctx = await pageContext(props.searchParams);
  const data = await loadArData();
  const customer = Number(ctx.get('customer'));
  return (
    <div className="max-w-5xl">
      <PageTitle title="New invoice" subtitle="The number, due date and GST are worked out for you." />
      <Card>
        <InvoiceForm
          action={createInvoice}
          data={data}
          today={ctx.today}
          asof={ctx.keep}
          defaultCustomerId={Number.isInteger(customer) && customer > 0 ? customer : null}
        />
      </Card>
    </div>
  );
}
