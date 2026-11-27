import { notFound } from 'next/navigation';
import { saveCustomer } from '@/lib/actions/customers';
import { loadArData } from '@/lib/ar/load';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { CustomerForm } from '@/components/forms/CustomerForm';
import { Card, PageTitle } from '@/components/ui';

export default async function EditCustomerPage(props: PageProps<'/customers/[id]/edit'>) {
  const [{ id }, { keep }] = await Promise.all([props.params, pageContext(props.searchParams)]);
  const data = await loadArData();
  const customer = data.customers.find((c) => c.id === Number(id));
  if (!customer) notFound();
  return (
    <div className="max-w-4xl">
      <PageTitle title={`Edit ${customer.code} · ${customer.name}`} />
      <Card>
        <CustomerForm
          action={saveCustomer.bind(null, customer.id)}
          customer={customer}
          asof={keep}
          cancelHref={href(`/customers/${customer.id}`, keep)}
        />
      </Card>
    </div>
  );
}
