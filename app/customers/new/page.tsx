import { saveCustomer } from '@/lib/actions/customers';
import { pageContext } from '@/lib/page';
import { href } from '@/lib/url';
import { CustomerForm } from '@/components/forms/CustomerForm';
import { Card, PageTitle } from '@/components/ui';

export default async function NewCustomerPage(props: PageProps<'/customers/new'>) {
  const { keep } = await pageContext(props.searchParams);
  return (
    <div className="max-w-4xl">
      <PageTitle title="New customer" />
      <Card>
        <CustomerForm action={saveCustomer.bind(null, null)} asof={keep} cancelHref={href('/customers', keep)} />
      </Card>
    </div>
  );
}
