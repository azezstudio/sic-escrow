// Read-only configuration for the SIC task board.
// Everything here is public: contract address, chain and RPC endpoints.
// Change the RPCs (or pass ?rpc=<url> in the page URL) if the defaults are busy.
window.SIC_BOARD_CONFIG = {
  chainId: 8453,
  chainName: 'Base mainnet',
  contract: '0x6a156bb17046cb941b79ac7691b242163f98a472',
  explorer: 'https://basescan.org',
  usdcDecimals: 6,
  // Tried in order: the first one that answers is used, later ones are fallbacks.
  rpcUrls: [
    'https://mainnet.base.org',
    'https://base.llamarpc.com',
    'https://base-rpc.publicnode.com'
  ],
  // Tasks are read in small batches with a pause between them, never one request per task.
  batchSize: 10,
  pauseMs: 250,
  maxRetries: 3
};
