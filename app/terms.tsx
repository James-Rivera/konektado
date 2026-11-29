import { PolicyScreen } from '@/components/PolicyScreen';
import { termsOfService } from '@/constants/pilot-policies';

export default function TermsOfServiceScreen() {
  return <PolicyScreen policy={termsOfService} relatedHref="/privacy" relatedLabel="Privacy Policy" />;
}
