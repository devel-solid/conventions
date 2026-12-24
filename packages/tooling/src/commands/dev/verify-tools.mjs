import { initializeCheckout } from '../../utils/bootstrap.mjs';
import { checkNode, checkPnpm } from '../../utils/checkout.mjs';

initializeCheckout();

checkNode();
checkPnpm();
