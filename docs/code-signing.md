# 代码签名

两条路线并存，按分发渠道分工，**同一份 exe 只走一条**。

| 渠道 | 方案 | 客户端表现 |
| --- | --- | --- |
| GitHub Releases（对外） | SignPath Foundation（免费 OV） | 无需任何操作，UAC 显示 SignPath Foundation |
| Gitee / 内网 / 自家机器 | 自签名证书 | 导入根证书后显示发布者，否则仍是「未知发布者」 |

## 1. SignPath Foundation（对外发布）

申请入口 <https://signpath.org/apply>，项目级申请，通过后同一项目下所有 GitHub Actions 产物共用证书。

硬性前置：

- 仓库公开，构建全部在 **GitHub 托管 runner** 上完成（自建 runner 不行）。
- 签名对象必须是**同一次 workflow run 里 upload-artifact 上传的**文件，不能重新构建、不能二次提交。
- 签名完成后不得再改动产物（改了签名即失效）。
- 仓库安装 **SignPath GitHub App**，否则请求会被拒。
- 本 README 的「代码签名策略」段落必须保留固定措辞，审批人会核对。

批准后需要在 SignPath 后台拿到四个值，填进 `release.yml` 的签名 job：

| 变量 | 含义 |
| --- | --- |
| `vars.SIGNPATH_ORG_ID` | 组织 ID |
| `project-slug` | 项目短名，如 `labelxtcforge` |
| `signing-policy-slug` | `release-signing`（人工审批）/ `test-signing` |
| `artifact-configuration-slug` | 描述压缩包内哪个 PE 要签 |
| `secrets.SIGNPATH_API_TOKEN` | 提交签名请求用的 API token |

产物配置（Artifact Configuration）示例，单个 NSIS 安装包：

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file-set path="*.exe">
      <authenticode-sign/>
    </pe-file-set>
  </zip-file>
</artifact-configuration>
```

workflow 结构（两段式，禁止在签名 job 里重新构建）：

```yaml
  build-windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm tauri build --bundles nsis
      - id: upload
        uses: actions/upload-artifact@v4
        with:
          name: nsis-unsigned
          path: src-tauri/target/release/bundle/nsis/*.exe
          if-no-files-found: error

  sign-windows:
    needs: build-windows
    runs-on: windows-latest
    steps:
      - uses: signpath/github-action-submit-signing-request@v1
        with:
          api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
          organization-id: ${{ vars.SIGNPATH_ORG_ID }}
          project-slug: labelxtcforge
          signing-policy-slug: release-signing
          artifact-configuration-slug: nsis-installer
          github-artifact-id: ${{ needs.build-windows.outputs.artifact-id }}
          wait-for-completion: true
          output-artifact-directory: signed
```

> 注意：Tauri 的 `signCommand` 与 SignPath 互斥。CI 里必须保证产物**未签名**交给 SignPath，所以不要把自签命令写死在 `tauri.conf.json`。

## 2. 自签名证书（内网 / 本地）

生成（证书不含在仓库里，私钥自管）：

```powershell
$rsa = [System.Security.Cryptography.RSA]::Create(3072)
$req = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
    'CN=GuestXTC LabelXTCForge, O=LabelXTCForge, C=CN', $rsa,
    [System.Security.Cryptography.HashAlgorithmName]::SHA256,
    [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$req.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new(
    [System.Security.Cryptography.X509Certificates.X509KeyUsageFlags]::DigitalSignature, $true))
$oids = [System.Security.Cryptography.OidCollection]::new()
$oids.Add([System.Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.3')) | Out-Null
$req.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension]::new($oids, $false))
$cert = $req.CreateSelfSigned([DateTimeOffset]::Now.AddDays(-1), [DateTimeOffset]::Now.AddYears(5))
[IO.File]::WriteAllBytes('LabelXTCForge-selfsigned.pfx', $cert.Export('Pfx', '<密码>'))
[IO.File]::WriteAllBytes('LabelXTCForge-selfsigned.cer', $cert.Export('Cert'))
```

签名与校验：

```powershell
pwsh -File scripts/sign-windows.ps1 `
  -Path 'src-tauri\target\release\bundle\nsis\LabelXTCForge_0.9.114_x64-setup.exe' `
  -PfxPath 'C:\keys\LabelXTCForge-selfsigned.pfx' -PfxPassword '<密码>'
```

目标机器信任（管理员）：

```powershell
certutil -addstore -f Root "LabelXTCForge-selfsigned.cer"
```

自签名只对导入过该根证书的机器有效，SmartScreen 仍会按声誉判断，不能替代 OV/EV。
