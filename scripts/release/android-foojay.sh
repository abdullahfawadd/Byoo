#!/usr/bin/env bash
set -euo pipefail

repository=${1:?Supply a temporary Maven repository directory}
portal=https://plugins.gradle.org/m2
marker=org/gradle/toolchains/foojay-resolver-convention/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin/1.0.0/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin-1.0.0.pom
module=org/gradle/toolchains/foojay-resolver/1.0.0/foojay-resolver-1.0.0

verified_download() {
  local path=$1 checksum=$2
  mkdir -p -- "$repository/${path%/*}"
  curl --fail --silent --show-error --location --max-redirs 3 \
    --proto '=https' --proto-redir '=https' --retry 3 --retry-all-errors \
    --retry-max-time 120 --connect-timeout 15 --max-time 35 \
    "$portal/$path" --output "$repository/$path"
  (cd "$repository" && printf '%s  %s\n' "$checksum" "$path" | sha256sum --check)
}

# Gradle's official 1.0.0 release. The module metadata also records the shaded JAR's digest.
verified_download "$marker" f133249a18754ae6a1d2701d00d849b1afba7b0683ddb5fc1b18a70071cec2fa
verified_download "$module.pom" 9bc48b49e422d9edabc396ac18d8b041dfc22212d7fae8e35667d285d481029a
verified_download "$module.module" 6190cf0e42e664c11e1ac0a785699ab02b549cea34392c679f36d8a2c550fcb9
verified_download "$module.jar" 78b86a47dfdf7697c9bd15da78983fd80da7247d6e02fc106bdf07e0388b60a8
