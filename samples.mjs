/** What each endpoint's code samples ask for. `curl` is the path and its parameters; the rest use the SDKs. */
const samples = {
  getToken: {
    curl: [""],
    python: `print(guardara.token()["scopes"])`,
    javascript: `console.log((await guardara.token()).scopes);`,
    go: `
token, err := client.Token(ctx)
if err != nil {
	log.Fatal(err)
}
fmt.Println(token.Scopes)`,
  },
  listFindings: {
    curl: ["/findings", "status=open", "min_risk=70"],
    python: `
for finding in guardara.findings(status="open", min_risk=70):
    print(finding["risk_score"], finding["title"])`,
    javascript: `
for await (const finding of guardara.findings({ status: "open", min_risk: 70 })) {
  console.log(finding.risk_score, finding.title);
}`,
    go: `
filter := guardara.FindingsFilter{
	Status:  guardara.FindingStatusOpen,
	MinRisk: guardara.Ptr(70),
}
for finding, err := range client.Findings(filter).All(ctx) {
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(*finding.RiskScore, finding.Title)
}`,
  },
  listCloudChecks: {
    curl: ["/cloud-checks", "status=fail", "provider=aws"],
    python: `
for check in guardara.cloud_checks(status="fail", provider="aws"):
    print(check["check_name"], check["resource_id"])`,
    javascript: `
for await (const check of guardara.cloudChecks({ status: "fail", provider: "aws" })) {
  console.log(check.check_name, check.resource_id);
}`,
    go: `
filter := guardara.CloudChecksFilter{Status: "fail", Provider: "aws"}
for check, err := range client.CloudChecks(filter).All(ctx) {
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(check.CheckID, check.CheckName)
}`,
  },
  listIssues: {
    curl: ["/issues", "overdue=true"],
    python: `
for issue in guardara.issues(overdue=True):
    print(issue["due_at"], issue["title"], issue["top_finding"])`,
    javascript: `
for await (const issue of guardara.issues({ overdue: true })) {
  console.log(issue.due_at, issue.title, issue.top_finding);
}`,
    go: `
filter := guardara.IssuesFilter{Overdue: guardara.Ptr(true)}
for issue, err := range client.Issues(filter).All(ctx) {
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(issue.DueAt, issue.Title, issue.TopFinding)
}`,
  },
  listAttackPaths: {
    curl: ["/attack-paths", "status=open"],
    python: `
for path in guardara.attack_paths(status="open"):
    print(path["severity"], path["title"])`,
    javascript: `
for (const path of await guardara.attackPaths({ status: "open" })) {
  console.log(path.severity, path.title);
}`,
    go: `
paths, err := client.AttackPaths(ctx, guardara.AttackPathsFilter{Status: "open"})
if err != nil {
	log.Fatal(err)
}
for _, path := range paths {
	fmt.Println(path.Severity, path.Title)
}`,
  },
  listFixes: {
    curl: ["/attack-paths/fixes"],
    python: `
for fix in guardara.fixes()["data"]:
    print(len(fix["paths"]), fix["title"])`,
    javascript: `
for (const fix of (await guardara.fixes()).data) {
  console.log(fix.paths.length, fix.title);
}`,
    go: `
fixes, err := client.Fixes(ctx, guardara.FixesFilter{})
if err != nil {
	log.Fatal(err)
}
for _, fix := range fixes.Data {
	fmt.Println(len(fix.Paths), fix.Title)
}`,
  },
  listSboms: {
    curl: ["/sboms", "name=registry.example.com/app:1.4"],
    python: `
for sbom in guardara.sboms(name="registry.example.com/app:1.4"):
    print(sbom["id"], sbom["created_at"], sbom["component_count"])`,
    javascript: `
for await (const sbom of guardara.sboms({ name: "registry.example.com/app:1.4" })) {
  console.log(sbom.id, sbom.created_at, sbom.component_count);
}`,
    go: `
filter := guardara.SBOMsFilter{Name: "registry.example.com/app:1.4"}
for sbom, err := range client.SBOMs(filter).All(ctx) {
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(sbom.ID, sbom.CreatedAt, sbom.ComponentCount)
}`,
  },
  getSbom: {
    curl: ["/sboms/618"],
    python: `
for package in guardara.sbom(618)["packages"]:
    print(package["name"], package["version"])

cyclonedx = guardara.sbom_document(618, "cyclonedx")`,
    javascript: `
for (const { name, version } of (await guardara.sbom(618)).packages) {
  console.log(name, version);
}

const cyclonedx = await guardara.sbomDocument(618, "cyclonedx");`,
    go: `
sbom, err := client.SBOM(ctx, 618)
if err != nil {
	log.Fatal(err)
}
for _, pkg := range sbom.Packages {
	fmt.Println(pkg.Name, pkg.Version)
}`,
  },
  listCompliance: {
    curl: ["/compliance", "framework=cis:aws"],
    python: `
for standing in guardara.compliance(framework="cis:aws"):
    print(standing["name"], standing["posture"])`,
    javascript: `
for (const standing of await guardara.compliance({ framework: "cis:aws" })) {
  console.log(standing.name, standing.posture);
}`,
    go: `
standings, err := client.Compliance(ctx, guardara.ComplianceFilter{Framework: "cis:aws"})
if err != nil {
	log.Fatal(err)
}
for _, standing := range standings {
	fmt.Println(standing.Name, standing.Controls.Passed, "controls pass")
}`,
  },
};

/** An endpoint's samples by language, each one complete enough to paste. */
export function samplesFor(operationId, server) {
  const { curl: [path, ...parameters], python, javascript, go } = samples[operationId];
  return {
    curl: [
      `curl ${parameters.length ? "-G " : ""}${server}${path}`,
      `-H "Authorization: Bearer $GUARDARA_API_TOKEN"`,
      ...parameters.map(p => `-d ${p}`),
    ].join(" \\\n  "),
    python: `from guardara import Guardara\n\nguardara = Guardara()\n${python.trim()}`,
    javascript: `import { Guardara } from "guardara";\n\nconst guardara = new Guardara();\n${javascript.trim()}`,
    go: `client, err := guardara.New()\nif err != nil {\n\tlog.Fatal(err)\n}\n${go.trim()}`,
  };
}
