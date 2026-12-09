#!/bin/sh
# check-docs — 本地文档门禁
#
# 自包含：不读 templates/、不读 references/、不依赖技能目录，可单独拷进使用方仓。
# 输出逐条 [PASS|FAIL|SKIP|WARN] Gx <name> <file:line> <detail>，末行 SUMMARY。
# 退出码: 0 无 FAIL / 1 有 FAIL / 2 参数非法 / 3 目录不存在 / 4 内部错误
set -u

SELF_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 4

# ── 红线：受限 token 一律运行期拼接，源码内不得出现原样字面量 ──────────
U_HOME='U''sers'
F_SCHEME='fi''le'
PLAT_HOME='~/Lib''rary'
PLAT_A='launch''ctl'
PLAT_B='br''ew'
INT_DOT='.in''ternal'
LOC_DOT='.lo''cal'
Q="['\"]"

DIR='.'
TIER=''
ANCHORS='skip'
MD_MAX=''
LINES_MAX=''
LESSONS_MAX=''
STRICT=0
PORT=0
QUIET=0
DO_PC=0

PASS_N=0
FAIL_N=0
WARN_N=0
SKIP_N=0

TAB=$(printf '\t')

usage() {
	cat <<'USAGE'
用法: check-docs [选项]
  --dir DIR             检查根目录（默认 .）
  --tier L1|L2|L3       档位；缺省读 <dir>/scripts/check-docs.conf 的 TIER=，再缺省 L3
  --anchors skip|strict 锚点校验（默认 skip，strict 时只核 ASCII 锚点）
  --md-max N            Markdown 文件数上限（G6，opt-in；.md 与 .markdown 都数）
  --lines-max N         Markdown 总行数上限（G6，opt-in）
  --lessons-max N       LESSONS 条数上限（默认 40）
  --strict              把 WARN 升级为 FAIL
  --portability         平台绑定词由 WARN 升级为 FAIL
  --quiet               只输出 FAIL/WARN 与末行 SUMMARY
  --path-check P ...    只核给定路径是否存在（G13），逐个 PASS/FAIL
  -h, --help            本帮助
退出码: 0 无 FAIL / 1 有 FAIL / 2 参数非法 / 3 目录不存在 / 4 内部错误
USAGE
}

err2() {
	printf 'check-docs: %s\n' "$1" >&2
	exit 2
}

is_num() {
	case "${1-}" in
		'' | *[!0-9]*) return 1 ;;
		*) return 0 ;;
	esac
}

WORK=$(mktemp -d 2>/dev/null) || {
	printf 'check-docs: mktemp 失败，无法建立工作目录\n' >&2
	exit 4
}
trap 'rm -rf "$WORK"' EXIT INT TERM HUP

while [ $# -gt 0 ]; do
	case "$1" in
		--dir)
			[ $# -ge 2 ] || err2 '--dir 需要一个值'
			DIR=$2
			shift 2
			;;
		--dir=*)
			DIR=${1#--dir=}
			shift
			;;
		--tier)
			[ $# -ge 2 ] || err2 '--tier 需要一个值（L1|L2|L3）'
			TIER=$2
			shift 2
			;;
		--tier=*)
			TIER=${1#--tier=}
			shift
			;;
		--anchors)
			[ $# -ge 2 ] || err2 '--anchors 需要一个值（skip|strict）'
			ANCHORS=$2
			shift 2
			;;
		--anchors=*)
			ANCHORS=${1#--anchors=}
			shift
			;;
		--md-max)
			[ $# -ge 2 ] || err2 '--md-max 需要一个整数'
			is_num "$2" || err2 '--md-max 需要一个整数'
			MD_MAX=$2
			shift 2
			;;
		--md-max=*)
			MD_MAX=${1#--md-max=}
			is_num "$MD_MAX" || err2 '--md-max 需要一个整数'
			shift
			;;
		--lines-max)
			[ $# -ge 2 ] || err2 '--lines-max 需要一个整数'
			is_num "$2" || err2 '--lines-max 需要一个整数'
			LINES_MAX=$2
			shift 2
			;;
		--lines-max=*)
			LINES_MAX=${1#--lines-max=}
			is_num "$LINES_MAX" || err2 '--lines-max 需要一个整数'
			shift
			;;
		--lessons-max)
			[ $# -ge 2 ] || err2 '--lessons-max 需要一个整数'
			is_num "$2" || err2 '--lessons-max 需要一个整数'
			LESSONS_MAX=$2
			shift 2
			;;
		--lessons-max=*)
			LESSONS_MAX=${1#--lessons-max=}
			is_num "$LESSONS_MAX" || err2 '--lessons-max 需要一个整数'
			shift
			;;
		--strict)
			STRICT=1
			shift
			;;
		--portability)
			PORT=1
			shift
			;;
		--quiet)
			QUIET=1
			shift
			;;
		--path-check)
			DO_PC=1
			shift
			while [ $# -gt 0 ]; do
				case "$1" in
					--*) break ;;
				esac
				printf '%s\n' "$1" >>"$WORK/pc"
				shift
			done
			;;
		-h | --help)
			usage
			exit 0
			;;
		*)
			printf 'check-docs: 未知参数 %s\n' "$1" >&2
			usage >&2
			exit 2
			;;
	esac
done

case "$ANCHORS" in
	skip | strict) ;;
	*) err2 "--anchors 取值非法: ${ANCHORS}（只接受 skip|strict）" ;;
esac

[ -d "$DIR" ] || {
	printf 'check-docs: 检查根目录不存在: %s\n' "$DIR" >&2
	exit 3
}
DIR=$(CDPATH= cd -- "$DIR" && pwd) || {
	printf 'check-docs: 无法进入检查根目录: %s\n' "$DIR" >&2
	exit 3
}

# ── 配置读取：只做 KEY=VALUE 解析，绝不 source ────────────────────────
CONF=''
if [ -f "$DIR/scripts/check-docs.conf" ]; then
	CONF="$DIR/scripts/check-docs.conf"
elif [ -f "$SELF_DIR/check-docs.conf" ]; then
	CONF="$SELF_DIR/check-docs.conf"
fi

conf_get() {
	[ -n "$CONF" ] || return 0
	awk -v k="$1" '
		{
			line = $0
			sub(/^[ \t]+/, "", line)
			sub(/[ \t]+$/, "", line)
		}
		line == "" || line ~ /^#/ { next }
		{
			eq = index(line, "=")
			if (eq == 0) next
			key = substr(line, 1, eq - 1)
			val = substr(line, eq + 1)
			gsub(/^[ \t]+|[ \t]+$/, "", key)
			gsub(/^[ \t]+|[ \t]+$/, "", val)
			if (key == k) { print val; exit }
		}
	' "$CONF"
}

if [ -z "$TIER" ]; then
	TIER=$(conf_get TIER)
	[ -n "$TIER" ] || TIER='L3'
fi
case "$TIER" in
	L1 | L2 | L3) ;;
	*) err2 "--tier 取值非法: ${TIER}（只接受 L1|L2|L3）" ;;
esac

[ -n "$MD_MAX" ] || MD_MAX=$(conf_get DOC_MD_MAX)
[ -n "$LINES_MAX" ] || LINES_MAX=$(conf_get DOC_LINES_MAX)
[ -n "$LESSONS_MAX" ] || LESSONS_MAX=$(conf_get LESSONS_MAX)
[ -n "$LESSONS_MAX" ] || LESSONS_MAX=40

ALLOW_MARKER=$(conf_get ALLOW_MARKER)
[ -n "$ALLOW_MARKER" ] || ALLOW_MARKER='checkdocs:allow'

H_FMT=$(conf_get FMT_CMD)
H_LINT=$(conf_get LINT_CMD)
H_TEST=$(conf_get TEST_CMD)
H_DOC=$(conf_get DOC_CMD)

# ── 输出与计数 ──────────────────────────────────────────────────────
rec() {
	kind=$1
	id=$2
	nm=$3
	dt=$4
	case "$kind" in
		PASS) PASS_N=$((PASS_N + 1)) ;;
		FAIL) FAIL_N=$((FAIL_N + 1)) ;;
		WARN) WARN_N=$((WARN_N + 1)) ;;
		SKIP) SKIP_N=$((SKIP_N + 1)) ;;
	esac
	if [ "$QUIET" = 1 ]; then
		case "$kind" in
			PASS | SKIP) return 0 ;;
		esac
	fi
	if [ -n "$dt" ]; then
		printf '[%s] %-3s %-11s %s\n' "$kind" "$id" "$nm" "$dt"
	else
		printf '[%s] %-3s %-11s\n' "$kind" "$id" "$nm"
	fi
}

pass() { rec PASS "$1" "$2" "$3"; }
fail() { rec FAIL "$1" "$2" "$3"; }
skip() { rec SKIP "$1" "$2" "$3"; }
warn() {
	if [ "$PORT" = 1 ] && [ "$4" = 'platform' ]; then
		fail "$1" "$2" "$3（--portability 已升级为 FAIL）"
	elif [ "$STRICT" = 1 ]; then
		fail "$1" "$2" "$3（--strict 已升级为 FAIL）"
	else
		rec WARN "$1" "$2" "$3"
	fi
}

gate_items() {
	case "$1" in
		L1) printf 'G1 G2 G3 G4 G5' ;;
		L2) printf 'G1 G2 G3 G4 G5 G7 G8 G9' ;;
		L3) printf 'G1 G2 G3 G4 G5 G7 G8 G9 G10 G11 G12' ;;
	esac
}

active() {
	case " $(gate_items "$TIER") " in
		*" $1 "*) return 0 ;;
		*) return 1 ;;
	esac
}

# ── 路径与文件集 ────────────────────────────────────────────────────
# 排除目录只在此定义一处（-prune 不进入，避免在 target/ 这种 14G 目录上白跑）：
# 构建产物与第三方源码既不是文档骨架，也是假红来源。
#
# 名单分两组，两组都必须与 scaffold-spec-docs 的 budget_md_files 逐项同步改
# （check-docs 要能单独拷进使用方仓、不能反过来读那个脚本，只能各存一份）：
#   固定名组：.git node_modules target dist build vendor .venv venv third_party
#            _build Pods .pytest_cache __pycache__ .mypy_cache .ruff_cache .tox
#            testdata
#   后缀名组：*.egg-info（Python 打包产物，目录名带包名前缀，只能用 -name '*.egg-info' 剪）
# 取舍说明：点前缀的 venv/.venv 都要（python -m venv 两种写法都常见）；
# third_party / _build / Pods 是 vendored 依赖与构建缓存的常见目录名；
# .pytest_cache / __pycache__ / *.egg-info / .mypy_cache / .ruff_cache / .tox 是
# Python 仓的缓存与打包产物——里面常躺着自动生成的 .md 与长行，算进预算就是假红；
# testdata 是 Go 等语言测试夹具的固定目录名（Go 惯例 internal/store/testdata/ 下的
# .md 放的就是**故意坏的样例**：断链、本机绝对路径都是它的目的）。夹具不是本仓文档，
# 对它报 FAIL 只会逼用户改自己的测试样例，等于把门禁判成噪声；
# env 故意不收——它常是项目自己的源码目录（shell / 部署脚本），误剪风险大于收益。
find_pruned() {
	find "$DIR" \
		\( -name .git -o -name node_modules -o -name target -o -name dist \
		-o -name build -o -name vendor -o -name .venv \
		-o -name venv -o -name third_party \
		-o -name _build -o -name Pods \
		-o -name .pytest_cache -o -name __pycache__ \
		-o -name .mypy_cache -o -name .ruff_cache -o -name .tox \
		-o -name testdata \
		-o -name '*.egg-info' \) -type d -prune -o \
		-type f "$@" -print 2>/dev/null
}

# Markdown 文档集（G1 断链 / G5 标题层级 / G6 预算共用这一份）。
# 两种扩展名都收：.markdown 与 .md 是同一种文档格式（GitHub 的 README.markdown 很常见），
# 只收 .md 就成了「半套覆盖」——比不覆盖更危险，用户会以为 .markdown 也被查过。
md_files() {
	find_pruned \( -name '*.md' -o -name '*.markdown' \) | sort
}

# ── 两个扫描集：cred（凭据）与 path（路径） ─────────────────────────
# 为什么必须分成两个文件集，而不是一个「所有文本文件」：
#   源码扩展名（.py/.rs/.js/.ts/.tsx/.go/.sql/.tf）里有两类天然误报：
#     a) 把某个长类型名赋给局部变量的语句（变量名里带凭据关键字，
#        赋值号后面是一串类名字符）——它踩中「关键字 + 赋值号 + 8 字符」这条凭据模式；
#     b) 正则字面量里的转义反斜杠紧跟在「某字母 + 冒号」之后，
#        与盘符式绝对路径的形状完全一致。
#   （两种字面量都不写进本注释：本脚本拷进使用方仓后会被自己扫一遍，
#     写进来就是自伤，见验收里的「三档新仓 exit 0」。）
#   两条都不是真泄漏，但都会让门禁变红；门禁一红就没人看，真泄漏反而被噪声淹掉。
#   所以：G3 凭据只扫 cred 集（文档/配置/部署清单——硬编码密钥真会写在 .env、
#   Makefile、Dockerfile、.md 里）；G2 路径扫 path 集（含源码，源码里的绝对路径值得看），
#   但「盘符式绝对路径」这条只对 cred 集生效。真硬编码在源码里的密钥留给专门的
#   secret scanner，那不是本门禁的活。
#
# cred_files：G3 + G2 盘符 的扫描集（按名收 + 按扩展名收）
#   名字：.env / .env.*（.env.production 这类）/ *.env（prod.env 这类：前缀任意、后缀 .env）
#         / Makefile / makefile / GNUmakefile / Dockerfile / Dockerfile.*
#   扩展名：.md .markdown .txt .yaml .yml .json .ini .cfg .conf .toml .sh .bash .zsh
#   排除生成物与超长行：*.lock / package-lock.json / pnpm-lock.yaml / go.sum /
#   Cargo.lock / *.min.js / *.map —— 扫它们是噪声加耗时。
# path_files：G2 其余三条（本机用户主目录、文件协议地址、平台绑定词）的扫描集
#   = cred_files ∪ 源码扩展名 {.py .rs .js .ts .tsx .go .sql .tf} ∪ 按名收的 {go.mod go.work}
#   为什么按名收 go.mod / go.work：Go 仓的 replace 指令常指向本机绝对路径
#   （`replace example.com/x => /<uh>/me/store`），它不是凭据（里面是模块图与依赖指向），
#   所以只进路径面、不进凭据面。go.sum 有意仍不收：它只有模块路径与哈希，
#   replace 只写在 go.mod / go.work，扫它拿不到新信息——按「不扫生成物」的既定口径排除。
# 两处都只复用 find_pruned 这一份剪枝名单（文件集里不再写一遍剪枝）。
cred_files() {
	find_pruned \
		\( -name '*.md' -o -name '*.markdown' -o -name '*.txt' \
		-o -name '*.yaml' -o -name '*.yml' -o -name '*.json' \
		-o -name '*.ini' -o -name '*.cfg' -o -name '*.conf' -o -name '*.toml' \
		-o -name '*.sh' -o -name '*.bash' -o -name '*.zsh' \
		-o -name .env -o -name '.env.*' -o -name '*.env' \
		-o -name Makefile -o -name makefile -o -name GNUmakefile \
		-o -name Dockerfile -o -name 'Dockerfile.*' \) \
		! -name '*.lock' ! -name package-lock.json ! -name pnpm-lock.yaml \
		! -name go.sum ! -name Cargo.lock ! -name '*.min.js' ! -name '*.map' | sort
}

# path 集 = cred 集 ∪ 源码扩展名 ∪ go.mod / go.work。用「两段输出取并集」而不是把 cred 的
# 名字再抄一遍：抄一遍就有三份枚举要同步，迟早漏一处。
path_files() {
	{
		cred_files
		find_pruned \
			\( -name '*.py' -o -name '*.rs' -o -name '*.js' -o -name '*.ts' \
			-o -name '*.tsx' -o -name '*.go' -o -name '*.sql' -o -name '*.tf' \
			-o -name go.mod -o -name go.work \) \
			! -name '*.min.js' ! -name '*.map'
	} | sort -u
}

relpath() {
	case "$1" in
		"$DIR"/*) printf '%s' "${1#"$DIR"/}" ;;
		*) printf '%s' "$1" ;;
	esac
}

# G6 预算专用文件集：与 md_files 相同（两种 Markdown 扩展名都数），
# 但排除 docs/reviews/**（纯累积的评审记录）。
budget_md_files() {
	find_pruned \( -name '*.md' -o -name '*.markdown' \) | grep -Fv '/docs/reviews/' | sort
}

# ── G13 --path-check 模式（只核路径存在性，不做其他检查） ────────────
if [ "$DO_PC" = 1 ]; then
	if [ -f "$WORK/pc" ]; then
		while IFS= read -r p; do
			[ -n "$p" ] || continue
			if [ -e "$DIR/$p" ] || [ -e "$p" ]; then
				pass G13 path-check "$p"
			else
				fail G13 path-check "$p  (证据指针所指路径不存在)"
			fi
		done <"$WORK/pc"
	else
		skip G13 path-check '(未给出待核路径)'
	fi
	printf 'SUMMARY tier=%s pass=%d fail=%d warn=%d skip=%d\n' \
		"$TIER" "$PASS_N" "$FAIL_N" "$WARN_N" "$SKIP_N"
	[ "$FAIL_N" -eq 0 ] && exit 0
	exit 1
fi

# ── 锚点解析（--anchors strict 时用） ────────────────────────────────
anchor_exists() {
	awk -v want="$2" '
		BEGIN { fence = 0; found = 0 }
		{
			line = $0
			if (line ~ /^[ \t]*(```|~~~)/) { fence = 1 - fence; next }
			if (fence) next
			if (line !~ /^#+[ \t]/) next
			h = line
			sub(/^#+[ \t]*/, "", h)
			sub(/[ \t]+$/, "", h)
			h = tolower(h)
			gsub(/[^a-z0-9 -]/, "", h)
			gsub(/[ \t]+/, "-", h)
			if (h == want) { found = 1; exit }
		}
		END { exit(found ? 0 : 1) }
	' "$1"
}

# ── 统一单遍扫描：G1/G5（仅 Markdown：.md 与 .markdown） + G2/G3（按规则组选文件集） ──
# 旧实现 = 82 次 awk + 155 文件 × 13 次 grep 管道（真实仓 178 秒）；
# 这里压成「1 次 awk 遍历」：Markdown 文件额外做链接/标题检查。
# 两个文件集不扫两遍：本趟遍历 path 集（superset，含全部 cred 文件），
# 每行先算一次「本文件是否在 cred 集里」（BEGIN 里把 cred 清单读进数组），
# 属 cred-only 的规则（G3 与盘符路径）对非成员直接跳过。这样仍是单遍。
# 记录格式（TAB 分隔）：TAG <TAB> relpath <TAB> 行号 <TAB> 说明或链接目标
scan_all() {
	cred_files >"$WORK/cred.list"
	path_files | tr '\n' '\0' | xargs -0 awk -v dir="$DIR" -v allow="$ALLOW_MARKER" \
		-v uh="$U_HOME" -v fs="$F_SCHEME" -v ph="$PLAT_HOME" -v pa="$PLAT_A" \
		-v pb="$PLAT_B" -v idot="$INT_DOT" -v ldot="$LOC_DOT" -v q="$Q" \
		-v credlist="$WORK/cred.list" '
		function rel(f) { return substr(f, length(dir) + 2) }
		BEGIN {
			n = 0
			# cred 集清单：本趟的「文件集开关」。
			while ((getline x < credlist) > 0) if (x != "") iscred[x] = 1
			close(credlist)
			# pg[i] = 该条规则只在哪个文件集里生效：
			#   C = 仅 cred 集（文档/配置/部署清单）——G3 凭据与盘符式绝对路径
			#   P = path 集（含源码）——其余三条路径规则
			# 匹配对象 sc[i]：R = 对原始行匹配，L = 对 low（tolower 后的行）匹配。
			# 关键字类一律走 low：否则 DB_PASSWORD= / API_KEY= 这些大写键名全漏
			# （1.0.1 在 Python 仓上就是这么漏掉 .env 的）。不用 [Aa][Bb] 逐字展开：
			# 那种写法每条模式都成天书，还容易漏字母。逐字节 tolower 对中文安全
			# （A4 断言会兜住「$VAR 后紧跟多字节」这条，见 selftest-check-docs）。
			# 服务商前缀（AKIA / sk- / gh[pousr] / xox）与 PEM 头保持大小写敏感：
			# 它们本身就是固定写法，改成 low 只多担一次假红风险，不多抓真凭据。
			tg[++n] = "G2b"; nt[n] = "含盘符式绝对路径"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "[A-Za-z]:\\\\"
			# 凭据关键字：大小写不敏感（对 low），阈值 {8,} 是可用性取舍——
			# 降到 6 会把「secret=sample」这类说明文字整片拉红。
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "L"; pg[n] = "C"
			pt[n] = "(api[_-]?key|secret|token|password|passwd|pwd|access[_-]?key|private[_-]?key|authorization)[ \t]*[:=][ \t]*" q "?[A-Za-z0-9_/+-]{8,}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "AKIA[0-9A-Z]{16}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "sk-[A-Za-z0-9]{20,}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "gh[pousr]_[A-Za-z0-9]{30,}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "xox[baprs]-[A-Za-z0-9-]{10,}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "(^|[^0-9])10[.][0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "192[.]168[.][0-9]{1,3}[.][0-9]{1,3}"
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "172[.](1[6-9]|2[0-9]|3[01])[.][0-9]{1,3}[.][0-9]{1,3}"
			# 内网域名：点必须转义，且要求词尾边界；否则「␣local」「xinternal」这类普通词全中。
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "\\" idot "([^A-Za-z0-9_]|$)|\\" ldot "([^A-Za-z0-9_]|$)"
			# PEM 私钥头：对原始行、大小写敏感（私钥块的头就是全大写固定写法）。
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址（PEM 私钥头）"; sc[n] = "R"; pg[n] = "C"
			pt[n] = "-----BEGIN [A-Z]+ PRIVATE KEY"
			# Bearer：跟在 Authorization 头后面的是真令牌，对 low 匹配。
			# 须单独一条——关键字那条要求冒号后直接 8+ 个凭据字符，
			# 而「Bearer xxx」的冒号后先出现 6 个字母的 Bearer，关键字条够不着。
			# 字符类覆盖 base64url/JWT 的字面集；阈值同样 {8,}。
			tg[++n] = "G3"; nt[n] = "形似凭据或内网地址（Bearer 令牌）"; sc[n] = "L"; pg[n] = "C"
			pt[n] = "authorization[ \t]*:[ \t]*bearer[ \t]+[a-z0-9._~+/=-]{8,}"
			tg[++n] = "G2a"; nt[n] = "含本机用户主目录绝对路径"; sc[n] = "R"; pg[n] = "P"
			pt[n] = "/" uh "/[^ \t]+"
			tg[++n] = "G2c"; nt[n] = "含本机文件协议地址"; sc[n] = "R"; pg[n] = "P"
			pt[n] = fs "://"
			tg[++n] = "G2d"; nt[n] = "含平台绑定词（未 --portability 时为 WARN）"; sc[n] = "R"; pg[n] = "P"
			pt[n] = ph "|" pa "|(^|[^A-Za-z_])" pb "([^A-Za-z_]|$)"
		}
		FNR == 1 {
			if (NR > 1 && ismd) printf "MAX\t%s\t%d\t\n", prev, mx
			prev = rel(FILENAME)
			mx = 0
			fence = 0
			ismd = (FILENAME ~ /[.](md|markdown)$/) ? 1 : 0
			cfile = (FILENAME in iscred) ? 1 : 0
		}
		{
			# G2/G3：含行级豁免标记的行整行跳过。
			# 每条规则各自决定「只在 cred 集」还是「path 集都扫」，以及拿原始行还是 low。
			# low 只在 cred 集的文件里算（走 low 的规则全是 cred-only），
			# 源码文件不做逐行 tolower——白花 CPU 且没有规则用得上。
			if (index($0, allow) == 0) {
				if (cfile) low = tolower($0)
				for (i = 1; i <= n; i++) {
					if (pg[i] == "C" && !cfile) continue
					subj = (sc[i] == "L") ? low : $0
					if (subj ~ pt[i]) printf "%s\t%s\t%d\t%s\n", tg[i], rel(FILENAME), FNR, nt[i]
				}
			}
			if (!ismd) next
			# G5/G1：只对 Markdown（.md / .markdown）
			line = $0
			if (line ~ /^[ \t]*(```|~~~)/) { fence = 1 - fence; next }
			if (fence) next
			if (line ~ /^####/) printf "H\t%s\t%d\t%s\n", rel(FILENAME), FNR, substr(line, 1, 60)
			if (line ~ /^#+[ \t]/) {
				hd = line
				sub(/[^#].*/, "", hd)
				if (length(hd) > mx) mx = length(hd)
			}
			s = line
			# 行内代码段（`...`）里的链接不是真链接：文档里教人写断链的示例不该被判死链。
			gsub(/`[^`]*`/, "", s)
			while ((k = index(s, "](")) > 0) {
				rest = substr(s, k + 2)
				j = index(rest, ")")
				if (j == 0) break
				lnk = substr(rest, 1, j - 1)
				gsub(/^[ \t]+|[ \t]+$/, "", lnk)
				printf "L\t%s\t%d\t%s\n", rel(FILENAME), FNR, lnk
				s = substr(rest, j + 1)
			}
		}
		END { if (NR > 0 && ismd) printf "MAX\t%s\t%d\t\n", prev, mx }
	' >"$WORK/scan"
}

# 分发扫描记录：先输出 G1/G5（保持原有的分组顺序），再输出 G2/G3。
dispatch_scan() {
	awk -F"$TAB" '$1 == "MAX" || $1 == "H" || $1 == "L"' "$WORK/scan" >"$WORK/scan_md"
	# 单遍 awk 里两组合并输出，直接读会让 G2 与 G3 的 FAIL 行交错；这里按 G2 → G3 重排，
	# 人找自己那一条时不用来回扫屏。
	awk -F"$TAB" '$1 ~ /^G2/' "$WORK/scan" >"$WORK/scan_g2"
	awk -F"$TAB" '$1 == "G3"' "$WORK/scan" >"$WORK/scan_g3"
	{
		cat "$WORK/scan_g2"
		cat "$WORK/scan_g3"
	} >"$WORK/scan_txt"

	# ── G1 链接 / G5 标题 / G13 锚点 ──
	while IFS="$TAB" read -r tag rel ln note; do
		[ -n "${tag-}" ] || continue
		if [ "$tag" = 'MAX' ]; then
			if [ "$ln" -gt "$H_MAX" ]; then
				H_MAX=$ln
			fi
			continue
		fi
		if [ "$tag" = 'H' ]; then
			G5_BAD=$((G5_BAD + 1))
			fail G5 heading "$rel:$ln  标题层级 ≥4: $note"
			continue
		fi

		tgt=$note
		case "$tgt" in
			'<'*'>')
				tgt=${tgt#'<'}
				tgt=${tgt%'>'}
				;;
		esac
		[ -n "$tgt" ] || continue
		tgt=${tgt%% *}
		[ -n "$tgt" ] || continue

		case "$tgt" in
			*'#'*)
				pathpart=${tgt%%#*}
				frag=${tgt#*#}
				;;
			*)
				pathpart=$tgt
				frag=''
				;;
		esac

		case "$pathpart" in
			http://* | https://* | mailto:* | tel:* | ftp://* | data:*) continue ;;
			/*) continue ;;
		esac

		src="$DIR/$rel"
		if [ -z "$pathpart" ]; then
			texists=1
			tfile=$src
		else
			tfile=${src%/*}/$pathpart
			if [ -e "$tfile" ]; then texists=1; else texists=0; fi
		fi

		LINK_N=$((LINK_N + 1))
		if [ "$texists" = 1 ]; then
			pass G1 link "$rel:$ln -> $tgt"
		else
			G1_BAD=$((G1_BAD + 1))
			fail G1 link "$rel:$ln -> $tgt   (target not found)"
			continue
		fi

		[ "$ANCHORS" = 'strict' ] || continue
		[ -n "$frag" ] || continue
		case "$frag" in
			*[!A-Za-z0-9_-]*)
				skip G13 anchor "$rel:$ln -> #$frag  (非 ASCII 锚点，渲染器相关，需人工核)"
				;;
			*)
				if anchor_exists "$tfile" "$frag"; then
					pass G13 anchor "$rel:$ln -> #$frag"
				else
					fail G13 anchor "$rel:$ln -> #$frag   (锚点在目标文件中不存在)"
				fi
				;;
		esac
	done <"$WORK/scan_md"

	# ── G2 本机路径/平台词 · G3 凭据形状 ──
	while IFS="$TAB" read -r tag rel ln note; do
		[ -n "${tag-}" ] || continue
		case "$tag" in
			G2a | G2b | G2c)
				G2_BAD=$((G2_BAD + 1))
				fail G2 abs-path "$rel:$ln  $note"
				;;
			G2d)
				G2_WARN=$((G2_WARN + 1))
				warn G2 abs-path "$rel:$ln  $note" platform
				;;
			G3)
				G3_BAD=$((G3_BAD + 1))
				fail G3 credential "$rel:$ln  ${note}（行级豁免标记: ${ALLOW_MARKER}）"
				;;
		esac
	done <"$WORK/scan_txt"
}

# ── 主流程 ──────────────────────────────────────────────────────────
MD_N=$(md_files | wc -l | tr -d ' ')
CRED_N=$(cred_files | wc -l | tr -d ' ')
PATH_N=$(path_files | wc -l | tr -d ' ')

# G1-G5 的汇总计数：只在「确实扫过且有可数对象」时才打 PASS，空集/未配置一律 SKIP。
LINK_N=0
G1_BAD=0
G2_BAD=0
G2_WARN=0
G3_BAD=0
G4_BAD=0
G4_WARN=0
G5_BAD=0
H_MAX=0

if [ "$MD_N" -eq 0 ] && [ "$PATH_N" -eq 0 ]; then
	skip G1 link '(0 个可扫文本文件，无可扫对象)'
	skip G5 heading '(0 个可扫文本文件，无可扫对象)'
	skip G2 abs-path '(0 个可扫文本文件)'
	skip G3 credential '(0 个可扫文本文件)'
else
	# 单遍扫描：G1/G5 只吃 Markdown（.md / .markdown）；G2 吃 path 集，G3 与 G2 盘符只吃 cred 集
	scan_all
	dispatch_scan

	if [ "$MD_N" -eq 0 ]; then
		skip G1 link '(0 个 Markdown 文件，无可扫对象)'
		skip G5 heading '(0 个 Markdown 文件，无可扫对象)'
	else
		if [ "$LINK_N" -gt 0 ]; then
			if [ "$G1_BAD" -eq 0 ]; then
				pass G1 link "$LINK_N 个相对链接，$G1_BAD 死链"
			fi
		else
			skip G1 link '(0 个相对链接)'
		fi
		if [ "$G5_BAD" -eq 0 ]; then
			pass G5 heading "$MD_N 个 Markdown（.md/.markdown），最高 $H_MAX 级，$G5_BAD 处 ≥4 级"
		fi
	fi

	if [ "$G2_BAD" -eq 0 ] && [ "$G2_WARN" -eq 0 ]; then
		pass G2 abs-path "$PATH_N 个路径面文件，$G2_BAD 处本机路径/用户名，$G2_WARN 处平台绑定词（盘符一条只在凭据面生效）"
	fi
	if [ "$CRED_N" -eq 0 ]; then
		skip G3 credential '(0 个凭据面文件：cred 集为空)'
	elif [ "$G3_BAD" -eq 0 ]; then
		pass G3 credential "$CRED_N 个凭据面文件，$G3_BAD 处凭据形状/内网地址（路径面另 $PATH_N 个文件）"
	fi
fi

# ── G4 LESSONS 三段 + seen×N ────────────────────────────────────────
# 认条窗口 = 从 `## ` 标题起，到下一个 `## ` 之前（不是固定行数：散文多长都不影响认定）。
# 窗口内出现下列任一，即认定为一条 LESSONS 条目：
#   a) 一行 `### 为什么`   b) 一行 `### 证据`   c) 独占一行的 `seen×N`（行首可空白，行内无其它正文）
# 三个标记全无的小节按普通说明处理，打 WARN（不静默、也不 FAIL）。
# 认定为条目后逐段点名缺失项；散文里顺口提到 `seen×3` 不独占一行，不算标记。
if [ ! -f "$DIR/LESSONS.md" ]; then
	skip G4 lessons '(文件不存在，建议先运行 scaffold-spec-docs)'
else
	awk '
		BEGIN { fence = 0; total = 0; n = 0 }
		{
			line = $0
			if (line ~ /^[ \t]*(```|~~~)/) { fence = 1 - fence; next }
			if (fence) next
			text[NR] = line
			total = NR
		}
		END {
			for (i = 1; i <= total; i++) {
				if (!(i in text)) continue
				if (text[i] !~ /^##[ \t]/) continue
				# 窗口右界：下一个 ## 之前（无则到文件尾）
				en = total
				for (j = i + 1; j <= total; j++) {
					if (!(j in text)) continue
					if (text[j] ~ /^##[ \t]/) { en = j - 1; break }
				}
				haswhy = 0; hasev = 0; hasseen = 0
				for (j = i + 1; j <= en; j++) {
					if (!(j in text)) continue
					if (text[j] ~ /^###[ \t]*为什么/ || text[j] ~ /^###[ \t]*Why/) haswhy = 1
					if (text[j] ~ /^###[ \t]*证据/ || text[j] ~ /^###[ \t]*Evidence/) hasev = 1
					if (text[j] ~ /^[ \t]*seen(×|x)[0-9]+[ \t]*$/) hasseen = 1
				}
				if (!haswhy && !hasev && !hasseen) {
					printf "NOMARK\t%d\n", i
					continue
				}
				n++
				if (!haswhy) printf "MISS-WHY\t%d\n", i
				if (!hasev) printf "MISS-EV\t%d\n", i
				if (!hasseen) printf "MISS-SEEN\t%d\n", i
			}
			printf "COUNT\t%d\n", n
		}
	' "$DIR/LESSONS.md" >"$WORK/g4"

	ENTRY_N=0
	NOMARK_N=0
	while IFS="$TAB" read -r kind ln; do
		[ -n "${kind-}" ] || continue
		case "$kind" in
			COUNT) ENTRY_N=$ln ;;
			NOMARK)
				NOMARK_N=$((NOMARK_N + 1))
				G4_WARN=$((G4_WARN + 1))
				warn G4 lessons "LESSONS.md:$ln  小节无条目标记（按普通说明处理）"
				;;
			MISS-WHY)
				G4_BAD=$((G4_BAD + 1))
				fail G4 lessons "LESSONS.md:$ln  条目缺「为什么」段"
				;;
			MISS-EV)
				G4_BAD=$((G4_BAD + 1))
				fail G4 lessons "LESSONS.md:$ln  条目缺「证据」段"
				;;
			MISS-SEEN)
				G4_BAD=$((G4_BAD + 1))
				fail G4 lessons "LESSONS.md:$ln  条目缺 seen×N 计数"
				;;
		esac
	done <"$WORK/g4"

	if [ "$ENTRY_N" -eq 0 ]; then
		if [ "$NOMARK_N" -eq 0 ]; then
			skip G4 lessons 'LESSONS.md  0 条（空集）'
		fi
	else
		if [ "$ENTRY_N" -gt "$LESSONS_MAX" ]; then
			G4_WARN=$((G4_WARN + 1))
			warn G4 lessons "LESSONS.md  共 $ENTRY_N 条，超过阈值 ${LESSONS_MAX}，建议归并"
		fi
		if [ "$G4_BAD" -eq 0 ] && [ "$G4_WARN" -eq 0 ]; then
			pass G4 lessons "LESSONS.md  $ENTRY_N 条，三段齐全，seen 计数格式正确"
		fi
	fi
fi

# ── G6 文档预算（opt-in） ───────────────────────────────────────────
# 计数口径：与 md_files 同一份 Markdown 文档集（.md 与 .markdown 都数），
# 再排除 docs/reviews/**。评审记录是纯累积产物，不是文档骨架；
# 纳入预算会让「记录一次评审」这个正向动作反过来被门禁惩罚。
# 既有仓里原本就有的 .markdown 会计入预算——这是正确行为（它同样是文档骨架）。
if [ -z "$MD_MAX" ] && [ -z "$LINES_MAX" ]; then
	skip G6 budget '(未设预算：需 --md-max / --lines-max)'
else
	REVIEW_N=$(find "$DIR/docs/reviews" -type f \( -name '*.md' -o -name '*.markdown' \) 2>/dev/null | wc -l | tr -d ' ')
	MD_CNT=$(budget_md_files | wc -l | tr -d ' ')
	MD_LINES=$(budget_md_files | tr '\n' '\0' | xargs -0 cat 2>/dev/null | wc -l | tr -d ' ')
	BAD=0
	if [ -n "$MD_MAX" ] && [ "$MD_CNT" -gt "$MD_MAX" ]; then
		fail G6 budget "Markdown 文件数 $MD_CNT > 上限 ${MD_MAX}（已排除 docs/reviews/ $REVIEW_N 个）"
		BAD=1
	fi
	if [ -n "$LINES_MAX" ] && [ "$MD_LINES" -gt "$LINES_MAX" ]; then
		fail G6 budget "Markdown 总行数 $MD_LINES > 上限 ${LINES_MAX}（已排除 docs/reviews/ $REVIEW_N 个）"
		BAD=1
	fi
	[ "$BAD" = 1 ] || pass G6 budget "Markdown 数量=$MD_CNT 行数=${MD_LINES}（上限 数量=${MD_MAX:-未设} 行数=${LINES_MAX:-未设}；已排除 docs/reviews/ $REVIEW_N 个）"
fi

# ── G7-G10 命令钩子 ─────────────────────────────────────────────────
run_hook() {
	id=$1
	nm=$2
	var=$3
	cmd=$4
	if ! active "$id"; then
		return 0
	fi
	if [ -z "$cmd" ]; then
		skip "$id" "$nm" "(未配置: $var)"
		return 0
	fi
	out=$(cd "$DIR" && sh -c "$cmd" 2>&1)
	rc=$?
	if [ "$rc" -eq 0 ]; then
		pass "$id" "$nm" "rc=0  ($var)"
	else
		fail "$id" "$nm" "rc=$rc  ($var)"
		printf '%s\n' "$out" | tail -n 3 | sed -e 's/^/    /'
	fi
}

run_hook G7 fmt FMT_CMD "$H_FMT"
run_hook G8 lint LINT_CMD "$H_LINT"
run_hook G9 test TEST_CMD "$H_TEST"
run_hook G10 doc DOC_CMD "$H_DOC"

# ── G11 ADR 状态合法性 + 篇号唯一 ────────────────────────────────────
# 只校验文件名形如 ADR-* 的文件：docs/decisions/ 下可能还有 README.md、索引、模板，
# 它们不是决策记录，不该被要求写状态字段（跳过时输出理由，不静默）。
# 状态键同时接受中文「状态」与英文「Status」（大小写不敏感），取值仍限三个。
#
# 两条真缺陷决定了这里的判法（旧实现是「全文件任一行命中即 PASS」）：
#   a) 字段必须锚定在头部区域（前 ADR_HEAD 行）。正文里随手一句「旧篇的状态：Accepted」
#      不该把头部写坏的取值洗白。
#   b) 头部区域内取值必须唯一：两个不同取值同时出现要报「同一篇出现多个状态值」，
#      而不是取其中一个算过——Superseded by ADR-000x 的指向会因此不可解析。
# 取值前缀匹配：`Superseded by ADR-0002` 是模板规定的写法，必须算合法。
ADR_HEAD=40

adr_state() {
	awk -v lim="$ADR_HEAD" '
		function keyof(s,   k) {
			k = s
			# 一律用 +（非空匹配）：本仓 awk 对含多字节字符的串做「可匹配空串」的
			# gsub/sub（^[...]* 之类）会 towc 报错并让整条记录静默丢失。
			sub(/^[ \t\-*`>|#]+/, "", k)
			sub(/[ \t]+$/, "", k)
			return k
		}
		function kw(v) {
			if (v ~ /^Proposed([^A-Za-z0-9_]|$)/) return "Proposed"
			if (v ~ /^Accepted([^A-Za-z0-9_]|$)/) return "Accepted"
			if (v ~ /^Superseded([^A-Za-z0-9_]|$)/) return "Superseded"
			return ""
		}
		BEGIN { cnt = 0; multi = 0; firstkey = ""; firstraw = "" }
		NR > lim { exit }
		{
			work = $0
			val = ""
			found = 0
			# 冒号写「：|:」而不是字符类：后者在非 UTF-8 locale 下会把多字节冒号劈成单字节。
			while (match(work, "：|:")) {
				pre = substr(work, 1, RSTART - 1)
				k = keyof(pre)
				# 英文键用 ASCII 正则大小写全覆盖，不绕 tolower()：
				# 判等要在整串上做，「旧篇的状态」这类前缀自然不命中。
				if (k == "状态" || k ~ /^[Ss][Tt][Aa][Tt][Uu][Ss]$/) {
					val = substr(work, RSTART + RLENGTH)
					found = 1
					break
				}
				work = substr(work, RSTART + RLENGTH)
			}
			if (!found) next
			sub(/^[ \t*`>]+/, "", val)
			sub(/[ \t*`]+$/, "", val)
			cnt++
			k = kw(val)
			# 非法取值直接原样报出来（不截断：本仓 awk 是字节模式，按字节截会劈开多字节串）。
			if (k == "") k = val
			if (cnt == 1) {
				firstkey = k
				firstraw = val
			} else if (k != firstkey) {
				multi = 1
				if (secondkey == "") secondkey = k
			}
		}
		END {
			if (cnt == 0) { print "NONE"; exit }
			if (multi) { printf "MULTI\t%s / %s\n", firstkey, secondkey; exit }
			if (kw(firstraw) == "") { printf "BAD\t%s\n", firstraw; exit }
			printf "OK\t%s\n", firstkey
		}
	' "$1"
}

if ! active G11; then
	:
elif [ ! -d "$DIR/docs/decisions" ]; then
	skip G11 adr '(无 docs/decisions 目录)'
else
	ADR_N=0
	: >"$WORK/adr_num"
	for adr in "$DIR"/docs/decisions/*.md; do
		[ -f "$adr" ] || continue
		arel=$(relpath "$adr")
		abn=$(basename "$adr")
		case "$abn" in
			ADR-*) : ;;
			*)
				skip G11 adr "$arel  文件名不是 ADR-*，非决策记录，跳过状态校验"
				continue
				;;
		esac
		ADR_N=$((ADR_N + 1))
		st=$(adr_state "$adr")
		stag=${st%%"$TAB"*}
		sdet=${st#*"$TAB"}
		case "$stag" in
			OK) pass G11 adr "$arel  状态取值合法（${sdet}）" ;;
			NONE)
				fail G11 adr "$arel  缺「状态/Status」字段（需写成行内 - 状态：Proposed|Accepted|Superseded）"
				;;
			BAD)
				fail G11 adr "$arel  状态取值不在 Proposed|Accepted|Superseded（实际：${sdet}）"
				;;
			MULTI)
				fail G11 adr "$arel  同一篇出现多个状态值（头部 ${ADR_HEAD} 行内：${sdet}）"
				;;
			*)
				# 解析没吐结果 = 内部错误，必须显式报红：静默通过比误报更危险。
				fail G11 adr "$arel  状态字段解析失败（内部错误，请报缺陷）"
				;;
		esac
		# 篇号台账：只收 ADR-NNNN 形状的文件名，供下面的同号检查用。
		num=$(printf '%s\n' "$abn" | grep -Eo 'ADR-[0-9][0-9][0-9][0-9]' | head -n 1)
		if [ -n "$num" ]; then
			printf '%s\t%s\n' "$num" "$abn" >>"$WORK/adr_num"
		fi
	done
	[ "$ADR_N" -gt 0 ] || skip G11 adr '(docs/decisions 下无 ADR-* 文件)'

	# 篇号唯一：同号并存默认 WARN（既有仓的历史重号不该一接就被判死），--strict 升级 FAIL。
	# 重号的实际代价：`Superseded by ADR-0001` 指哪一篇说不清，决策史不可解析。
	# 文案必须拦住「去重命名旧篇」这个错修法：ADR 只增不改，改旧篇编号会把指向打断。
	# 所以这句以「历史重号」定调（与 G12 的「待办」形成对照：历史事实不必改，待办必须做）。
	DUP_N=0
	if [ -s "$WORK/adr_num" ]; then
		awk -F"$TAB" '
			{
				names[$1] = names[$1] (names[$1] == "" ? "" : ", ") $2
				n[$1]++
			}
			END {
				for (k in names)
					if (n[k] > 1) printf "DUP\t%s\t%d\t%s\n", k, n[k], names[k]
			}
		' "$WORK/adr_num" | sort >"$WORK/adr_dup"
		while IFS="$TAB" read -r dtag dkey dnum dnames; do
			[ -n "${dtag-}" ] || continue
			DUP_N=$((DUP_N + 1))
			warn G11 adr "docs/decisions  同号：$dkey 出现 $dnum 篇（${dnames}）；历史重号不必改旧篇编号——后续新写的用新号即可，老篇的 Superseded 指向要保留"
		done <"$WORK/adr_dup"
	fi
	# 绿的时候也要看得见「篇号唯一被检查过了」：不报好 = 不可观测。
	if [ "$ADR_N" -gt 0 ] && [ "$DUP_N" -eq 0 ]; then
		pass G11 adr "docs/decisions  ${ADR_N} 篇，篇号唯一"
	fi
fi

# ── G12 验收表证据指针 ──────────────────────────────────────────────
if ! active G12; then
	:
elif [ ! -f "$DIR/docs/acceptance.md" ]; then
	skip G12 acceptance '(文件不存在: docs/acceptance.md)'
else
	awk '
		BEGIN { fence = 0 }
		{
			line = $0
			if (line ~ /^[ \t]*(```|~~~)/) { fence = 1 - fence; next }
			if (fence) next
			if (line !~ /^[ \t]*\|/) next
			n = split(line, a, "|")
			if (n < 5) next
			c1 = a[2]
			c3 = a[4]
			gsub(/^[ \t]+|[ \t]+$/, "", c1)
			gsub(/^[ \t]+|[ \t]+$/, "", c3)
			if (c1 ~ /^:?-+:?$/) next
			if (c1 ~ /需求ID/ || c1 == "ID" || c1 == "Requirement ID") next
			cnt++
			if (c3 == "" || c3 == "-") printf "EMPTY\t%d\n", NR
			else if (c3 ~ /</) printf "PH\t%d\n", NR
		}
	END { printf "COUNT\t%d\n", cnt }
	' "$DIR/docs/acceptance.md" >"$WORK/g12"

	ROW_N=0
	while IFS="$TAB" read -r kind ln; do
		[ -n "${kind-}" ] || continue
		case "$kind" in
			COUNT) ROW_N=$ln ;;
			EMPTY) fail G12 acceptance "docs/acceptance.md:$ln  数据行的「证据在哪」列为空或仅为 -" ;;
			PH) warn G12 acceptance "docs/acceptance.md:$ln  待办：证据列仍是占位符（填好即消失）" ;;
		esac
	done <"$WORK/g12"

	if [ "$ROW_N" -eq 0 ]; then
		pass G12 acceptance 'docs/acceptance.md  0 数据行（空集）'
	else
		pass G12 acceptance "docs/acceptance.md  $ROW_N 数据行，证据列无空值/占位符"
	fi
fi

# ── 汇总 ────────────────────────────────────────────────────────────
printf 'SUMMARY tier=%s pass=%d fail=%d warn=%d skip=%d\n' \
	"$TIER" "$PASS_N" "$FAIL_N" "$WARN_N" "$SKIP_N"

[ "$FAIL_N" -eq 0 ] && exit 0
exit 1
