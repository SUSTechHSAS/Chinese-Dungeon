import {
  generateDeathCertificateWithRuntime,
  verifyDeathCertificateWithRuntime,
} from '../application/death-signatures.js';

/** persistence/signatures: retain public certificate bindings as thin entries. */
export const id = 'persistence/signatures';

export function install($game) {
  // Original statement 811, HTML line 52611
  $game.defineFunction('生成死亡凭证', function 生成死亡凭证(L) {
    return generateDeathCertificateWithRuntime($game, L);
  });

  // Original statement 812, HTML line 52642
  $game.defineFunction('验证死亡凭证', function 验证死亡凭证(凭证, 待验层数) {
    return verifyDeathCertificateWithRuntime($game, 凭证, 待验层数);
  });
}
