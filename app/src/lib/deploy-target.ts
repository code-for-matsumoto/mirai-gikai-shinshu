/**
 * デプロイ先。Worker・DB・キャッシュを、デプロイ先ごとに別に持つ。
 * Void は Cloudflare の名前付き環境を扱えないので、Worker の名前と
 * リソースの ID の記録（deploy/<デプロイ先>.lock.json）を切り替えて分ける。
 */
export const DEPLOY_TARGETS = ["staging", "production"] as const;

export type DeployTarget = (typeof DEPLOY_TARGETS)[number];

/** Worker の名前。URL は https://<名前>.code4matsumoto.workers.dev になる。 */
export const WORKER_NAMES: Record<DeployTarget, string> = {
  staging: "mirai-gikai-shinshu-staging",
  production: "mirai-gikai-shinshu",
};

export function isDeployTarget(value: string): value is DeployTarget {
  return DEPLOY_TARGETS.some((target) => target === value);
}

/**
 * 環境変数 DEPLOY_TARGET の値からデプロイ先を決める。
 * 指定がなければ staging（ローカルのビルドが本番の名前にならないようにする）。
 * 知らない値は、黙って staging にせずエラーにする。
 */
export function resolveDeployTarget(value: string | undefined): DeployTarget {
  if (value === undefined || value === "") {
    return "staging";
  }
  if (!isDeployTarget(value)) {
    throw new Error(
      `DEPLOY_TARGET は ${DEPLOY_TARGETS.join(" か ")} にする（指定された値: ${value}）`
    );
  }
  return value;
}
