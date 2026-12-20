import { Link } from 'react-router';
import { PageHeader } from '../components/ui';
import { useTitle } from '../lib/useTitle';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <>
      <PageHeader title="Page not found" description="There is no page at this address." />
      <Link className="btn btn-primary" to="/">
        Back to the overview
      </Link>
    </>
  );
}
