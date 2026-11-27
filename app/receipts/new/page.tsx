import { createReceipt } from '@/lib/actions/receipts';
import { loadArData } from '@/lib/ar/load';
import { pageContext } from '@/lib/page';
import { ReceiptForm } from '@/components/forms/ReceiptForm';
import { Card, PageTitle } from '@/components/ui';

export default async function NewReceiptPage(props: PageProps<'/receipts/new'>) {
  const ctx = await pageContext(props.searchParams);
  const data = await loadArData();
  const customer = Number(ctx.get('customer'));
  return (
    <div className="max-w-5xl">
      <PageTitle
        title="Record a payment"
        subtitle="The receipt and its allocations are saved together. TDS counts as payment: settlement value = bank amount + TDS."
      />
      <Card>
        <ReceiptForm
          action={createReceipt}
          data={data}
          today={ctx.today}
          asof={ctx.keep}
          defaultCustomerId={Number.isInteger(customer) && customer > 0 ? customer : null}
        />
      </Card>
    </div>
  );
}
