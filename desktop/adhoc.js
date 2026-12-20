// Mac: sin certificado de Apple todavía. Se firma "ad hoc" para que la Mac con chip de Apple la deje abrir
// (sin esto dice que la app "está dañada"). La primera vez igual hay que tocar "Abrir igual".
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function adhoc(ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  // En el armado "universal" (Intel + chip de Apple) se firma solo la app final, no las dos de paso.
  if (/-temp$/.test(ctx.appOutDir)) return;
  const appPath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath], { stdio: 'inherit' });
  console.log('  • firmada ad hoc:', appPath);
};
