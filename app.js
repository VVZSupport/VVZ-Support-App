
function startLiveMatchListener() {
  if (!firestore) return;

  onSnapshot(
    collection(firestore, "liveMatches"),
    snapshot => {
      liveMatches = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      liveMatches.sort((a, b) => {
        const aTime =
          a.updatedAt?.toMillis?.() || 0;
        const bTime =
          b.updatedAt?.toMillis?.() || 0;

        return bTime - aTime;
      });

      // Toon de wedstrijden aan supporters
      renderLiveMatches();

      // Werk ook het beheerdersscherm bij
      if (isAdmin) {
        renderAdminMatchManagement();
      }

      console.log(
        "Live wedstrijden ontvangen:",
        liveMatches.length
      );
    },
    error => {
      console.error(
        "Live wedstrijden ophalen mislukt:",
        error
      );

      const container =
        document.getElementById("liveMatchesList");

      if (container) {
        container.textContent =
          "De live wedstrijden konden niet worden geladen.";
      }
    }
  );
}
