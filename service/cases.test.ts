import { namingCases, serviceCases } from '../tests/service/cases';
import { startService } from './testing/database';

const { service, reset, stop } = await startService();
// Everyone in these comes from one address, and one goes through every rack there is.
beforeEach(() => reset(['signIns', 'visitorReads', 'linksFromVisitor', 'signUpLinks']));
afterEach(() => vi.useRealTimers());
afterAll(stop);

serviceCases(service);
namingCases(service);
