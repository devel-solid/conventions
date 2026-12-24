// Filtered scripts start in the tooling package. Their caller owns the checkout.
export function initializeCheckout(directory = process.env.INIT_CWD) {
  process.chdir(directory);
}
