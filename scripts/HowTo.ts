/**
 * Script : regles_du_jeu
 * 📘 Interface multilingue (Français, English, Español, Deutsch)
 * - Sert à afficher une notice pour utiliser le script AvatarScaleInput
 * - Supprimez l’objet "Delete this" après lecture
 *
 * ✍️ Réalisé par Raidouc */

import * as hz from 'horizon/core';
import * as hzui from 'horizon/ui';

class regles_du_jeu extends hzui.UIComponent<typeof regles_du_jeu> {
  static propsDefinition = {};

  private contenuRegles = new hzui.Binding("Veuillez sélectionner une langue.");
  private langueActuelle = "Aucune";
  private couleursBoutons: Record<string, hzui.Binding<string>> = {
    "Français": new hzui.Binding("white"),
    "English": new hzui.Binding("white"),
    "Español": new hzui.Binding("white"),
    "Deutsch": new hzui.Binding("white")
  };

  initializeUI(): hzui.UINode {
    return hzui.View({
      style: {
        backgroundColor: "rgba(255,255,255,1)",
        padding: 20,
        borderRadius: 20,
        width: 400,
        alignItems: "center"
      },
      children: [
        hzui.Text({
          text: "📘 Mode d'emploi",
          style: {
            fontSize: 20,
            fontWeight: "bold",
            color: hz.Color.black,
            marginBottom: 10
          }
        }),
        hzui.View({
          style: {
            flexDirection: "row",
            marginBottom: 15,
            flexWrap: "wrap",
            justifyContent: "center"
          },
          children: [
            this.creerBoutonLangue("Français"),
            this.creerBoutonLangue("English"),
            this.creerBoutonLangue("Español"),
            this.creerBoutonLangue("Deutsch")
          ]
        }),
        hzui.ScrollView({
          style: {
            height: 200,
            width: "100%",
            backgroundColor: "#f0f0f0",
            borderRadius: 10,
            padding: 10
          },
          children: hzui.Text({
            text: this.contenuRegles,
            style: {
              fontSize: 14,
              color: hz.Color.black
            }
          })
        })
      ]
    });
  }

  private creerBoutonLangue(langue: string): hzui.UINode {
    const couleur = this.couleursBoutons[langue];
    const base = "white";
    const survol = "#ADD8E6";
    const actif = "#90ee90";
    const appuye = "#b0d0e0";

    return hzui.Pressable({
      onClick: () => this.afficherRegles(langue),
      onEnter: () => couleur.set(survol),
      onExit: () => {
        const estSelectionne = this.langueActuelle === langue;
        couleur.set(estSelectionne ? actif : base);
      },
      onPress: () => couleur.set(appuye),
      onRelease: () => couleur.set(survol),
      children: hzui.Text({
        text: langue,
        style: {
          fontSize: 16,
          color: hz.Color.black
        }
      }),
      style: {
        width: 100,
        height: 40,
        backgroundColor: couleur,
        borderRadius: 10,
        justifyContent: "center",
        alignItems: "center",
        margin: 5
      }
    });
  }

  private afficherRegles(langue: string) {
    this.langueActuelle = langue;
    for (const cle in this.couleursBoutons) {
      this.couleursBoutons[cle].set(cle === langue ? "#90ee90" : "white");
    }

    if (langue === "Français") {
      this.contenuRegles.set(
        "🔧 Mode d'emploi : AvatarScaleInput\n\n" +
        "1️⃣ Placez l’asset nommé 'AvatarScaleInput' n’importe où dans votre monde (sous la map par exemple).\n" +
        "2️⃣ Ce script doit être exécuté en Local pour chaque joueur.\n" +
        "3️⃣ Il écoute automatiquement les inputs du joueur via un Asset Pool.\n" +
        "🎮 Appuyez sur la gâchette droite pour GRANDIR.\n" +
        "🎮 Appuyez sur la gâchette gauche pour RÉTRÉCIR.\n\n" +
        "🗑️ Supprimez l’objet 'Delete this' une fois ce message lu."
      );
    } else if (langue === "English") {
      this.contenuRegles.set(
        "🔧 User Guide: AvatarScaleInput\n\n" +
        "1️⃣ Place the 'AvatarScaleInput' asset anywhere in the world (e.g. under the map).\n" +
        "2️⃣ This script must run in Local mode for each player.\n" +
        "3️⃣ It automatically listens to player inputs via the Asset Pool.\n" +
        "🎮 Press Right Grip to GROW.\n" +
        "🎮 Press Left Grip to SHRINK.\n\n" +
        "🗑️ Delete the 'Delete this' object after reading."
      );
    } else if (langue === "Español") {
      this.contenuRegles.set(
        "🔧 Instrucciones: AvatarScaleInput\n\n" +
        "1️⃣ Coloca el asset 'AvatarScaleInput' en cualquier parte del mundo (debajo del mapa por ejemplo).\n" +
        "2️⃣ Este script debe ejecutarse en modo Local.\n" +
        "3️⃣ Escucha automáticamente las entradas del jugador mediante un Asset Pool.\n" +
        "🎮 Pulsa el gatillo derecho para CRECER.\n" +
        "🎮 Pulsa el gatillo izquierdo para ENCOGER.\n\n" +
        "🗑️ Elimina el objeto 'Delete this' después de leer esto."
      );
    } else if (langue === "Deutsch") {
      this.contenuRegles.set(
        "🔧 Anleitung: AvatarScaleInput\n\n" +
        "1️⃣ Platziere das Asset 'AvatarScaleInput' irgendwo in der Welt (z.B. unter der Karte).\n" +
        "2️⃣ Dieses Skript muss im lokalen Modus ausgeführt werden.\n" +
        "3️⃣ Es hört automatisch auf Spielereingaben über den Asset Pool.\n" +
        "🎮 Drücke den rechten Griff, um ZU WACHSEN.\n" +
        "🎮 Drücke den linken Griff, um ZU SCHRUMPFEN.\n\n" +
        "🗑️ Lösche das Objekt 'Delete this' nach dem Lesen."
      );
    }
  }
}

hzui.UIComponent.register(regles_du_jeu);
