import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * An ack clicked on the PR digest page, waiting for pr-watch on Steve's
 * laptop to pull it and apply it to its own acknowledged list.
 */
@Entity()
@Index('IDX_pr_digest_ack_url', ['url'], { unique: true })
export class PrDigestAck {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ type: 'varchar', length: 255 })
    public url!: string;

    @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    public requestedAt!: Date;
}
