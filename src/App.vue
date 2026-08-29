<script>
export default {
  name: 'App'
}
</script>

<template>
  <div class="app">
    <main class="shell">
      <header class="masthead">
        <h1 class="masthead__title">Sarcini</h1>
        <p class="masthead__subtitle">Ce ai de făcut astăzi</p>
      </header>
    </main>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  justify-content: center;
  padding: calc(var(--step) * 8) calc(var(--step) * 3);
}

.shell {
  width: 100%;
  max-width: 620px;
}

.masthead {
  margin-bottom: calc(var(--step) * 5);
}

.masthead__title {
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.masthead__subtitle {
  margin-top: 2px;
  color: var(--text-soft);
  font-size: 14px;
}
</style>
